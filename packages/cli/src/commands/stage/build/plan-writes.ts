import { plannedLabel, readDiscussion, revisionOf, type Write, type WriteOf } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { planRevision, withPlan, type PlanItem } from './plan-summary.ts';

/**
 * Pure: the running summary with the plan, and its digest in the mark, guarded by the body and
 * labels tolva read; issue numbers already known are shown on their items.
 */
export function planSummaryWrite(
  idea: Issue,
  items: readonly PlanItem[],
  numbers: ReadonlyMap<string, number> = new Map(),
): WriteOf<'discussion-summary'> {
  const { mark, summary } = readDiscussion(idea.body);
  return {
    subject: { kind: 'issue', number: idea.number },
    expected: { labels: idea.labels, revision: revisionOf(idea.body) },
    ...tolva('plan'),
    kind: 'discussion-summary',
    payload: {
      body: withPlan(summary, items, numbers),
      round: mark?.round ?? 0,
      ...(mark?.spec && { spec: mark.spec }),
      plan: planRevision(items),
    },
  };
}

/** Pure: once every planned issue is open, the idea's label, then the comment listing them. */
export function plannedWrites(idea: Issue, numbers: readonly number[]): Write[] {
  const subject = { kind: 'issue' as const, number: idea.number };
  const label: WriteOf<'label'> = {
    subject,
    expected: { labels: idea.labels },
    ...tolva('planned'),
    kind: 'label',
    payload: { add: [plannedLabel], remove: [] },
  };
  const comment: WriteOf<'comment'> = {
    subject,
    expected: {},
    ...tolva('planned'),
    kind: 'comment',
    payload: { body: plannedComment(numbers) },
  };
  return [label, comment];
}

/** Pure: what tolva says on the idea once its plan is opened as issues. */
export function plannedComment(numbers: readonly number[]): string {
  const list = numbers.map((number) => `#${number}`).join(', ');
  return (
    `The spec is planned as ${numbers.length} ${numbers.length === 1 ? 'issue' : 'issues'}, ` +
    `one pull request each: ${list}. The plan is at the top of this issue, and this idea is ` +
    `\`${plannedLabel}\`. tolva implements each planned issue once the issues it depends on are ` +
    'closed, one pull request at a time.'
  );
}

function tolva(action: string) {
  return { as: 'tolva', source: { command: 'stage:build', action } } as const;
}
