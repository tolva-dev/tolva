import { apiFindings } from './api-findings.ts';
import { differentialFindings } from './differential-findings.ts';
import { gainsFindings } from './gains-findings.ts';
import { newSignals } from '../signals/diff.ts';
import { fingerprint } from '../signals/fingerprint.ts';
import { reviewFindingFingerprint, transitionFingerprint } from './finding-fingerprints.ts';
import { releaseFindings } from './release-findings.ts';
import { runtimeFindings } from './runtime-findings.ts';
import { smokeFindings } from './smoke-findings.ts';
import type { TransitionFinding } from './transition.ts';
import type { Finding } from './verdicts.ts';
import type { ModelFinding, ReviewOutcome, VerifyInput } from './verify.ts';

/**
 * Rules whose new signals Verify raises as a finding kind of their own rather than `signals/new`,
 * so verdict rules weigh them apart: a benchmark regression asks for a decision.
 */
export const signalKinds: Readonly<Record<string, string>> = {
  'bench/regression': 'bench/regression',
};

const at = (path: string, line?: number) =>
  line === undefined ? `\`${path}\`` : `\`${path}:${line}\``;

/** Every Verify check as findings; checks report, the shared verdict decides. */
export function verifyFindings(input: VerifyInput): Finding[] {
  return [
    ...ciFindings(input),
    ...indicatorFindings(input),
    ...coverageFindings(input),
    ...transitionFindings(input),
    ...featureFindings(input),
    ...runtimeFindings(input.runtime),
    ...smokeFindings(input.smoke),
    ...differentialFindings(input.differential),
    ...releaseFindings(input.release),
    ...apiFindings(input.api, input.release),
    ...gainsFindings(input.tradeoff?.gains),
    ...reviewFindings(input),
  ];
}

function ciFindings({ checks, skipChecks }: VerifyInput): Finding[] {
  if (skipChecks) return [];
  return checks
    .filter((check) => check.conclusion === 'failure')
    .map((check) => ({
      check: 'ci',
      kind: 'ci/failed',
      severity: 'high',
      subject: check.name,
      message: `CI \`${check.name}\` failed${check.url ? ` ([log](${check.url}))` : ''}`,
      evidence: check.url ? { url: check.url } : {},
      fingerprint: fingerprint('ci/failed', check.name),
    }));
}

function indicatorFindings({ quality }: VerifyInput): Finding[] {
  const indicators = quality.aspects.flatMap((aspect) => aspect.indicators);
  const breaches = indicators
    .filter((indicator) => indicator.status === 'breach' && indicator.baseStatus !== 'breach')
    .map((indicator) => ({
      check: 'indicators',
      kind: 'indicators/breach',
      severity: 'high' as const,
      subject: indicator.id,
      message: `\`${indicator.id}\` went from ${indicator.baseStatus ?? 'unmeasured'} to ${indicator.status}`,
      evidence: { path: indicator.signals[0]?.location?.path ?? '.tolva/history' },
      fingerprint: fingerprint('indicators/breach', indicator.id),
    }));
  const signals = newSignals(quality).map((signal) => ({
    check: signalKinds[signal.rule]?.split('/')[0] ?? 'signals',
    kind: signalKinds[signal.rule] ?? 'signals/new',
    severity: signal.severity,
    subject: signal.rule,
    message: `${signal.location ? at(signal.location.path, signal.location.startLine ?? 1) : `\`${signal.target.id}\``} ${signal.message} (\`${signal.rule}\`)`,
    evidence: signal.location
      ? {
          path: signal.location.path,
          ...(signal.location.startLine !== undefined && { line: signal.location.startLine }),
        }
      : {},
    fingerprint: signal.fingerprint,
  }));
  return [...breaches, ...signals];
}

function coverageFindings({ patchCoverage }: VerifyInput): Finding[] {
  if (patchCoverage?.status !== 'fail') return [];
  return patchCoverage.uncovered.map((file) => ({
    check: 'coverage',
    kind: 'coverage/patch-below',
    severity: 'medium',
    subject: file.path,
    message: `${at(file.path)} lines ${file.lines.join(', ')} are not covered (patch ${patchCoverage.percent}%, threshold ${patchCoverage.threshold}%)`,
    evidence: { path: file.path, ...(file.lines[0] !== undefined && { line: file.lines[0] }) },
    fingerprint: fingerprint('coverage/patch-below', file.path),
  }));
}

const transitionKinds: Record<TransitionFinding['check'], string> = {
  'diff-budget': 'transition/over-budget',
  'test-tampering': 'transition/tests-reduced',
  'ignores-added': 'transition/ignores-added',
};

function transitionFindings({ transition }: VerifyInput): Finding[] {
  return transition.map((finding) => {
    const kind = transitionKinds[finding.check];
    return {
      check: 'transition',
      kind,
      severity: 'medium',
      subject: finding.path ?? 'the change',
      message: `${finding.path ? `${at(finding.path)} ` : ''}${finding.message}`,
      evidence: finding.path ? { path: finding.path.split(', ')[0] ?? finding.path } : {},
      fingerprint: transitionFingerprint(kind, finding.path),
    };
  });
}

function featureFindings({ features }: VerifyInput): Finding[] {
  if (!features) return [];
  const lost = features.lostEvidence.map((lost) => ({
    check: 'features',
    kind: 'features/evidence-lost',
    severity: 'high' as const,
    subject: lost.feature,
    message: `${at(lost.path)} lost ${lost.removed} test(s) backing invariant feature \`${lost.feature}\``,
    evidence: { path: lost.path },
    fingerprint: fingerprint('features/evidence-lost', lost.feature, lost.path),
  }));
  const changes = features.changes.map((change) => ({
    check: 'features',
    kind: features.gated ? 'features/change-needs-owner' : 'features/change',
    severity: 'medium' as const,
    subject: change.id,
    message: `Feature \`${change.id}\`: ${change.kind === 'status' ? `${change.from} → ${change.to}` : change.kind === 'added' ? `added as ${change.to}` : change.kind}`,
    evidence: { path: `.tolva/features/${change.id}.md` },
    fingerprint: fingerprint('features/change', change.id),
  }));
  return [...lost, ...changes];
}

function reviewFindings({ review }: VerifyInput): Finding[] {
  return review ? reviewOutcomeFindings(review) : [];
}

/** A review outcome, model or external, as findings for the shared verdict. */
export function reviewOutcomeFindings(review: ReviewOutcome): Finding[] {
  if (review.status === 'error')
    return [
      {
        check: 'review',
        kind: 'review/unavailable',
        severity: 'medium',
        subject: review.reviewer,
        message: `The review did not run: ${review.error ?? 'unknown error'}`,
        evidence: {},
        fingerprint: fingerprint('review/unavailable', review.reviewer),
        source: 'model',
      },
    ];
  return [
    ...review.findings.map((finding) => modelReviewFinding(finding, 'review/finding')),
    ...(review.disputed ?? []).map((finding) => modelReviewFinding(finding, 'review/disputed')),
  ];
}

/** A disputed finding keeps its fingerprint, so an override names it whatever the panel said. */
function modelReviewFinding(finding: ModelFinding, kind: string): Finding {
  return {
    check: 'review',
    kind,
    severity: finding.severity,
    subject: finding.path,
    message: `${at(finding.path, finding.line)} ${finding.title}`,
    evidence: { path: finding.path, ...(finding.line !== undefined && { line: finding.line }) },
    fingerprint: reviewFindingFingerprint(finding.path, finding.title),
    source: 'model',
  };
}
