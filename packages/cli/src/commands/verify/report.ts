import type { DiffReport, FeatureChange, ReviewUsage, VerifyOutcome } from '@tolva/core';
import { newSignals } from '@tolva/core';

export interface ReportInput {
  outcome: VerifyOutcome;
  quality: DiffReport;
  head: string;
  base: string;
  origin: string;
}

const icons = { pass: '✅', fail: '❌', pending: '⏳' } as const;

export function verifyReport({ outcome, quality, head, base, origin }: ReportInput): string {
  return [
    `## tolva verify: ${icons[outcome.verdict]} ${outcome.verdict}`,
    '',
    `Head \`${head.slice(0, 7)}\` · base \`${base.slice(0, 7)}\` · origin \`${origin}\``,
    '',
    ...summaryLines(outcome),
    '| Check | Result |',
    '| --- | --- |',
    `| CI | ${ciSummary(outcome)} |`,
    `| Indicators | ${indicatorSummary(outcome)} |`,
    `| Transition | ${outcome.transition.findings.length === 0 ? 'pass' : `${outcome.transition.findings.length} finding(s)`} |`,
    `| Features | ${featureSummary(outcome)} |`,
    `| Patch coverage | ${patchSummary(outcome)} |`,
    `| Review | ${reviewSummary(outcome)} |`,
    '',
    ...lookHere(outcome, quality),
  ].join('\n');
}

function ciSummary({ ci }: VerifyOutcome): string {
  if (ci.status === 'skipped') return 'judged by the CI checks themselves';
  if (ci.failing.length > 0) return `${ci.failing.length} failing`;
  return ci.pending.length > 0 ? `${ci.pending.length} pending` : 'pass';
}

function patchSummary({ patchCoverage }: VerifyOutcome): string {
  if (!patchCoverage) return 'no coverage artifact';
  if (patchCoverage.percent === null) return 'no executable lines added';
  const limit = patchCoverage.threshold === null ? '' : ` (threshold ${patchCoverage.threshold}%)`;
  return `${patchCoverage.percent}% of ${patchCoverage.total} added lines${limit}`;
}

function featureSummary({ features }: VerifyOutcome): string {
  if (!features) return 'not checked';
  const parts = [
    ...(features.lostEvidence.length > 0
      ? [`evidence removed for ${features.lostEvidence.length} invariant(s)`]
      : []),
    ...(features.changes.length > 0
      ? [`${features.changes.length} change(s)${features.needsOwner ? ' for the owner' : ''}`]
      : []),
  ];
  return parts.length === 0 ? 'pass' : parts.join(', ');
}

function reviewSummary({ review }: VerifyOutcome): string {
  if (!review) return 'not run';
  if (review.status === 'error') return `not available (${review.error})`;
  if (review.status === 'skipped') return `skipped (${review.reason})`;
  const agents =
    review.reviewer === review.refuter
      ? review.reviewer
      : `${review.reviewer}, refuted by ${review.refuter}`;
  const unverified = review.unverified ? `, ${review.unverified} unverified` : '';
  return `${review.findings.length} confirmed, ${review.refuted} refuted${unverified} (${agents})${usageText(review.usage)}`;
}

function indicatorSummary({ indicators }: VerifyOutcome): string {
  if (indicators.status === 'pass') return 'pass';
  return `${indicators.newSignals} new signal(s), ${indicators.breaches.length} breach(es)`;
}

function summaryLines({ review }: VerifyOutcome): string[] {
  const lines = [
    ...(review?.summary ? [review.summary] : []),
    ...(review?.risk ? [`Risk: **${review.risk.level}**`] : []),
  ];
  return lines.length === 0 ? [] : [...lines, ''];
}

function lookHere(outcome: VerifyOutcome, quality: DiffReport): string[] {
  const items = [
    ...outcome.ci.failing.map(
      (check) => `- CI \`${check.name}\` failed${check.url ? ` ([log](${check.url}))` : ''}`,
    ),
    ...outcome.indicators.breaches.map(
      (b) => `- \`${b.id}\` went from ${b.from ?? 'unmeasured'} to ${b.to}`,
    ),
    ...newSignals(quality).map((signal) => {
      const where = signal.location
        ? `${signal.location.path}:${signal.location.startLine ?? 1}`
        : signal.target.id;
      return `- \`${where}\` ${signal.message} (\`${signal.rule}\`)`;
    }),
    ...outcome.transition.findings.map(
      (f) => `- ${f.path ? `\`${f.path}\` ` : ''}${f.message} (\`${f.check}\`)`,
    ),
    ...(outcome.patchCoverage?.status === 'fail'
      ? outcome.patchCoverage.uncovered.map(
          (file) => `- \`${file.path}\` lines ${file.lines.join(', ')} are not covered`,
        )
      : []),
    ...(outcome.features?.lostEvidence ?? []).map(
      (lost) =>
        `- \`${lost.path}\` lost ${lost.removed} test(s) backing invariant feature \`${lost.feature}\``,
    ),
    ...(outcome.features?.changes ?? []).map(
      (change) => `- Feature \`${change.id}\`: ${describeChange(change)}`,
    ),
    ...(outcome.review?.risk?.riskiest ?? []).map(
      (spot) => `- \`${spot.path}\` (risk): ${spot.why}`,
    ),
    ...(outcome.review?.findings ?? []).map(
      (f) =>
        `- \`${f.path}${f.line ? `:${f.line}` : ''}\` **${f.title}** (${f.severity}): ${f.reasoning}`,
    ),
  ];
  return items.length === 0 ? ['Nothing needs a person.'] : ['### Look here first', '', ...items];
}

function describeChange(change: FeatureChange): string {
  if (change.kind === 'added') return `added as ${change.to}`;
  if (change.kind === 'removed') return 'removed';
  if (change.kind === 'status') return `${change.from} → ${change.to}`;
  return 'claims changed';
}

function usageText(usage: ReviewUsage | undefined): string {
  if (!usage) return '';
  const tokens = Math.round((usage.inputTokens + usage.outputTokens) / 1000);
  const cost = usage.costUsd > 0 ? `, $${usage.costUsd.toFixed(2)}` : '';
  return ` · ${usage.calls} call(s), ${tokens}k tokens${cost}`;
}
