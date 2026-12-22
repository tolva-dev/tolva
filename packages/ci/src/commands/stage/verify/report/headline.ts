import type { ReportInput } from './input.ts';
import { attentionSummary } from '@tolva/runtime/report/attention.ts';
import { commitUrl } from '@tolva/runtime/report/links.ts';
import { plural } from '@tolva/runtime/report/markdown.ts';
import { workTypeLine } from '@tolva/runtime/report/work-type.ts';
import { releaseLines } from './release.ts';

const icons = {
  pass: '✅',
  fail: '❌',
  reject: '⛔',
  pending: '⏳',
  'needs-decision': '🟡',
} as const;
const verdicts = {
  pass: 'pass',
  fail: 'fail',
  reject: 'reject',
  pending: 'pending',
  'needs-decision': 'needs a decision',
} as const;

/** The verdict, what needs a person and how to answer, which head was judged, and its work type. */
export function headline(input: ReportInput): string[] {
  const { verdict } = input.outcome;
  return [
    `## tolva verify: ${icons[verdict]} ${verdicts[verdict]}`,
    '',
    attentionLine(input),
    '',
    identity(input),
    '',
    workTypeLine(input.typed),
    '',
    ...releaseLines(input.outcome.release),
  ];
}

function attentionLine({ outcome, overrides }: ReportInput): string {
  const summary = attentionSummary(outcome.findings, overrides);
  if (summary) return summary;
  return outcome.ci.status === 'pending'
    ? `**Nothing needs a person yet**; waiting for ${plural(outcome.ci.pending.length, 'CI check')}.`
    : '**Nothing needs a person.**';
}

function identity({ forge, head, base, origin, change }: ReportInput): string {
  const added = change.files.reduce((sum, file) => sum + file.added, 0);
  const removed = change.files.reduce((sum, file) => sum + file.removed, 0);
  const stats = `${plural(change.files.length, 'file')} +${added} −${removed}`;
  return `Head [\`${head.slice(0, 7)}\`](${commitUrl(forge, head)}) · base \`${base.slice(0, 7)}\` · origin \`${origin}\` · ${stats}`;
}
