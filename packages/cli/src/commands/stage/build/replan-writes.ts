import {
  plannedLabel,
  readDiscussion,
  replanLabel,
  revisionOf,
  type Write,
  type WriteOf,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { plannedIssues } from './plan-issues.ts';
import { withoutPlan, type PlanItem } from './plan-summary.ts';

/** How far an implementation went over its planned item's diff budget. */
export interface OverBudget {
  lines: number;
  budget: number;
}

/**
 * Pure: the writes that send an idea back to planning because one planned issue's implementation
 * went over its budget: the issue says so and is `tolva:replan`, and the idea loses its plan and
 * its `tolva:planned` label, so the next run plans what is left again.
 */
export function replanWrites(planned: Issue, idea: Issue, over: OverBudget): Write[] {
  const onIssue = { kind: 'issue' as const, number: planned.number };
  const onIdea = { kind: 'issue' as const, number: idea.number };
  const { mark, summary } = readDiscussion(idea.body);
  const cleared: WriteOf<'discussion-summary'> = {
    subject: onIdea,
    expected: { labels: idea.labels, revision: revisionOf(idea.body) },
    ...tolva,
    kind: 'discussion-summary',
    payload: {
      body: withoutPlan(summary),
      round: mark?.round ?? 0,
      ...(mark?.spec && { spec: mark.spec }),
    },
  };
  return [
    {
      subject: onIssue,
      expected: {},
      ...tolva,
      kind: 'comment',
      payload: { body: overComment(over, idea.number) },
    },
    {
      subject: onIssue,
      expected: { labels: planned.labels },
      ...tolva,
      kind: 'label',
      payload: { add: [replanLabel], remove: [] },
    },
    cleared,
    {
      subject: onIdea,
      expected: { labels: idea.labels },
      ...tolva,
      kind: 'label',
      payload: { add: [], remove: [plannedLabel] },
    },
  ];
}

/** Pure: the idea's open planned issues a new plan no longer has, each told and closed. */
export function replacedWrites(
  idea: number,
  items: readonly PlanItem[],
  labeled: readonly Issue[],
): Write[] {
  const keys = new Set(items.map(({ key }) => key));
  return [...plannedIssues(idea, labeled)]
    .filter(([key, issue]) => issue.state === 'open' && !keys.has(key))
    .flatMap(([, issue]): Write[] => {
      const subject = { kind: 'issue' as const, number: issue.number };
      const body = `The plan of #${idea} was made again without this item; tolva closes it.`;
      return [
        { subject, expected: {}, ...replaced, kind: 'comment', payload: { body } },
        {
          subject,
          expected: { labels: issue.labels },
          ...replaced,
          kind: 'issue-close',
          payload: {},
        },
      ];
    });
}

/** Pure: what tolva says on a planned issue whose implementation went over its budget. */
export function overComment({ lines, budget }: OverBudget, idea: number): string {
  return (
    `The implementation of this issue changed ${lines} lines, over its diff budget of ${budget}, ` +
    `so tolva opened no pull request. The issue is \`${replanLabel}\`: the next run plans what is ` +
    `left of #${idea} again, splitting this item into smaller ones, and closes this issue once the ` +
    'new plan is open.'
  );
}

const tolva = { as: 'tolva', source: { command: 'stage:build', action: 'replan' } } as const;
const replaced = { as: 'tolva', source: { command: 'stage:build', action: 'plan' } } as const;
