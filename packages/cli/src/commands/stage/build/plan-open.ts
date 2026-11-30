import type { Effect } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { applyIssueSteps, planIssues } from '../../../runtime/issues/issues.ts';
import type { Writer } from '../../../runtime/writer/writer.ts';
import { planDraft, plannedIssues } from './plan-issues.ts';
import { planRevision, type PlanItem } from './plan-summary.ts';

/** The planned issues by item key, and the writes that opened or refreshed them. */
export interface OpenedItems {
  numbers: Map<string, number>;
  effects: Effect[];
}

const source = { command: 'stage:build', action: 'plan' };

/**
 * Opens or refreshes one planned issue per item, in plan order, so each names the issues it depends
 * on. A closed one is left as it is; a create the writer limits waits for a later run.
 */
export async function openItems(
  idea: number,
  items: readonly PlanItem[],
  labeled: readonly Issue[],
  writer: Writer,
): Promise<OpenedItems> {
  const existing = plannedIssues(idea, labeled);
  const revision = planRevision(items);
  return items.reduce<Promise<OpenedItems>>(
    async (pending, item) => {
      const { numbers, effects } = await pending;
      const issue = existing.get(item.key);
      if (issue?.state === 'closed')
        return { numbers: withNumber(numbers, item.key, issue.number), effects };
      const draft = planDraft(idea, { revision, item }, numbers);
      const steps = planIssues(issue ? [issue] : [], [draft], { maxNew: 1 }, source);
      const applied = await applyIssueSteps(writer, steps);
      const number = applied.issues[0]?.number;
      return {
        numbers: withNumber(numbers, item.key, number),
        effects: [...effects, ...applied.effects],
      };
    },
    Promise.resolve({ numbers: new Map(), effects: [] }),
  );
}

function withNumber(numbers: Map<string, number>, key: string, number: number | undefined) {
  return number === undefined ? numbers : new Map([...numbers, [key, number]]);
}
