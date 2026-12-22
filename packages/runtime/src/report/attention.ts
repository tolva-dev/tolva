import { usage, verdictTopic, type FindingEffect, type Override } from '@tolva/core';
import { plural } from './markdown.ts';

const needs = {
  reject: (count: number) =>
    `${plural(count, 'finding')} ${count === 1 ? 'rejects' : 'reject'} this change; tolva closes it`,
  block: (count: number) =>
    `${plural(count, 'finding')} ${count === 1 ? 'blocks' : 'block'} the merge`,
  decide: (count: number) => `${count} ${count === 1 ? 'needs' : 'need'} a decision`,
} as const;

/**
 * A rejection, or what blocks and what needs a decision with the answer commands; undefined when
 * nothing needs a person.
 */
export function attentionSummary(
  findings: readonly { effect: FindingEffect }[],
  overrides: readonly Override[] = [],
): string | undefined {
  const rejected = overrides.find((override) => override.action === 'reject');
  if (rejected)
    return `**Rejected by @${rejected.by}**${rejected.reason ? `: ${rejected.reason}` : ''}.`;
  const parts = (['reject', 'block', 'decide'] as const)
    .map((effect) => [effect, findings.filter((each) => each.effect === effect).length] as const)
    .filter(([, count]) => count > 0)
    .map(([effect, count]) => needs[effect](count));
  if (parts.length === 0) return undefined;
  return `**${parts.join(' · ')}.** Answer in a comment with ${usage(verdictTopic, 'fingerprint')}.`;
}
