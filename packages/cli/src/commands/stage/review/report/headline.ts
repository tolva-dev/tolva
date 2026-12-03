import type { Judged } from '@tolva/core';
import { attentionSummary } from '../../../../runtime/report/attention.ts';
import { commitUrl } from '../../../../runtime/report/links.ts';
import { plural, severityBadges } from '../../../../runtime/report/markdown.ts';
import { workTypeLine } from '../../../../runtime/report/work-type.ts';
import type { ReviewReportInput } from './input.ts';

const icons = {
  pass: '✅',
  fail: '❌',
  skipped: '➖',
  waiting: '⏳',
  'needs-decision': '🟡',
} as const;
const verdicts = {
  pass: 'pass',
  fail: 'fail',
  skipped: 'skipped',
  waiting: 'waiting',
  'needs-decision': 'needs a decision',
} as const;

/** The verdict, what needs a person and how to answer, the counts and the head, and the work type. */
export function headline(input: ReviewReportInput): string[] {
  const { verdict, judged, overrides, outcome } = input;
  return [
    `## tolva review: ${icons[verdict]} ${verdicts[verdict]}`,
    '',
    attentionSummary(judged, overrides) ?? '**Nothing needs a person.**',
    '',
    counts(input),
    '',
    workTypeLine(input.typed),
    '',
    ...(outcome.summary ? [outcome.summary, ''] : []),
  ];
}

function counts({ judged, outcome, external, forge, head }: ReviewReportInput): string {
  const refuted = [outcome, ...external].reduce((sum, each) => sum + each.refuted, 0);
  const unverified = [outcome, ...external].reduce((sum, each) => sum + (each.unverified ?? 0), 0);
  return [
    `${plural(judged.length, 'finding')}${bySeverity(judged)}`,
    `${refuted} refuted`,
    ...(unverified > 0 ? [`${unverified} unverified`] : []),
    `head [\`${head.slice(0, 7)}\`](${commitUrl(forge, head)})`,
  ].join(' · ');
}

function bySeverity(judged: readonly Judged[]): string {
  const parts = (['high', 'medium', 'low'] as const)
    .map(
      (severity) => [severity, judged.filter((each) => each.severity === severity).length] as const,
    )
    .filter(([, count]) => count > 0)
    .map(([severity, count]) => `${count} ${severityBadges[severity]}`);
  return parts.length > 0 ? ` (${parts.join(', ')})` : '';
}
