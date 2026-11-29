import {
  usage,
  verdictTopic,
  type DiffReport,
  type Judged,
  type Override,
  type VerifyOutcome,
} from '@tolva/core';
import { describeOverride } from '../../overrides.ts';

export interface ReportInput {
  outcome: VerifyOutcome;
  quality: DiffReport;
  head: string;
  base: string;
  origin: string;
  overrides?: readonly Override[];
}

const icons = { pass: '✅', fail: '❌', pending: '⏳', 'needs-decision': '🟡' } as const;

export function verifyReport({ outcome, head, base, origin, overrides }: ReportInput): string {
  return [
    `## tolva verify: ${icons[outcome.verdict]} ${outcome.verdict === 'needs-decision' ? 'needs a decision' : outcome.verdict}`,
    '',
    `Head \`${head.slice(0, 7)}\` · base \`${base.slice(0, 7)}\` · origin \`${origin}\``,
    '',
    '| Check | Result |',
    '| --- | --- |',
    `| CI | ${ciSummary(outcome)} |`,
    `| Indicators | ${indicatorSummary(outcome)} |`,
    `| Transition | ${outcome.transition.findings.length === 0 ? 'pass' : `${outcome.transition.findings.length} finding(s)`} |`,
    `| Features | ${featureSummary(outcome)} |`,
    `| Patch coverage | ${patchSummary(outcome)} |`,
    '',
    ...overrideLines(overrides ?? []),
    ...byEffect(outcome),
  ].join('\n');
}

function overrideLines(overrides: readonly Override[]): string[] {
  if (overrides.length === 0) return [];
  return ['### Overrides', '', ...overrides.map((each) => `- ${describeOverride(each)}`), ''];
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

function indicatorSummary({ indicators }: VerifyOutcome): string {
  if (indicators.status === 'pass') return 'pass';
  return `${indicators.newSignals} new signal(s), ${indicators.breaches.length} breach(es)`;
}

function byEffect({ findings }: VerifyOutcome): string[] {
  const line = (finding: Judged) =>
    `- ${finding.message}${finding.because ? ` (${finding.because})` : ''}`;
  const named = (finding: Judged) => `${line(finding)} \`${finding.fingerprint}\``;
  const section = (title: string, effect: Judged['effect']) => {
    const lines = findings
      .filter((finding) => finding.effect === effect)
      .map(effect === 'inform' ? line : named);
    return lines.length === 0 ? [] : [`### ${title}`, '', ...lines, ''];
  };
  const attention = [
    ...section('Blocks the merge', 'block'),
    ...section('Needs a decision', 'decide'),
  ];
  const information = section('For information', 'inform');
  const answer = `Answer in a comment with ${usage(verdictTopic, 'fingerprint')}.`;
  return [
    ...(attention.length === 0 ? ['Nothing needs a person.', ''] : [...attention, answer, '']),
    ...information,
  ];
}
