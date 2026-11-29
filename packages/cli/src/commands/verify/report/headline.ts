import { usage, verdictTopic, type FindingEffect, type VerifyOutcome } from '@tolva/core';
import type { ReportInput } from './input.ts';
import { commitUrl } from './links.ts';
import { plural } from './markdown.ts';

const icons = { pass: '✅', fail: '❌', pending: '⏳', 'needs-decision': '🟡' } as const;
const verdicts = {
  pass: 'pass',
  fail: 'fail',
  pending: 'pending',
  'needs-decision': 'needs a decision',
} as const;
const needs = {
  block: (count: number) =>
    `${plural(count, 'finding')} ${count === 1 ? 'blocks' : 'block'} the merge`,
  decide: (count: number) => `${count} ${count === 1 ? 'needs' : 'need'} a decision`,
} as const;

/** The verdict, what needs a person and how to answer, then which head was judged. */
export function headline(input: ReportInput): string[] {
  const { verdict } = input.outcome;
  return [
    `## tolva verify: ${icons[verdict]} ${verdicts[verdict]}`,
    '',
    attentionLine(input),
    '',
    identity(input),
    '',
  ];
}

function attentionLine({ outcome, overrides }: ReportInput): string {
  const rejected = overrides?.find((override) => override.action === 'reject');
  if (rejected)
    return `**Rejected by @${rejected.by}**${rejected.reason ? `: ${rejected.reason}` : ''}.`;
  const parts = (['block', 'decide'] as const)
    .map((effect) => [effect, countOf(outcome, effect)] as const)
    .filter(([, count]) => count > 0)
    .map(([effect, count]) => needs[effect](count));
  if (parts.length > 0)
    return `**${parts.join(' · ')}.** Answer in a comment with ${usage(verdictTopic, 'fingerprint')}.`;
  return outcome.ci.status === 'pending'
    ? `**Nothing needs a person yet**; waiting for ${plural(outcome.ci.pending.length, 'CI check')}.`
    : '**Nothing needs a person.**';
}

function identity({ repo, head, base, origin, change }: ReportInput): string {
  const added = change.files.reduce((sum, file) => sum + file.added, 0);
  const removed = change.files.reduce((sum, file) => sum + file.removed, 0);
  const stats = `${plural(change.files.length, 'file')} +${added} −${removed}`;
  return `Head [\`${head.slice(0, 7)}\`](${commitUrl(repo, head)}) · base \`${base.slice(0, 7)}\` · origin \`${origin}\` · ${stats}`;
}

function countOf(outcome: VerifyOutcome, effect: FindingEffect): number {
  return outcome.findings.filter((finding) => finding.effect === effect).length;
}
