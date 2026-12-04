import { plannedLabel, readDiscussion, type Effect } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import type { Built } from './approved.ts';
import { writeStep } from './approved.ts';
import type { IdeaRun } from './idea.ts';
import { draftPlan } from './plan-draft.ts';
import { openItems } from './plan-open.ts';
import { planIn, planRevision, type PlanItem } from './plan-summary.ts';
import { plannedWrites, planSummaryWrite } from './plan-writes.ts';
import { replacedWrites } from './replan-writes.ts';

/** Pure: the plan an idea's body records, none yet, or one edited since tolva wrote it. */
export function recordedPlan(body: string): PlanItem[] | 'none' | 'edited' {
  const { mark, summary } = readDiscussion(body);
  if (!mark?.plan) return 'none';
  const items = planIn(summary);
  return items && planRevision(items) === mark.plan ? items : 'edited';
}

/**
 * One goal idea: draft and record its plan when it has none, then open the planned issues the
 * writer allows, show them in the plan, and label the idea once every one is open; an open issue
 * of an earlier plan the new one dropped is closed then.
 */
export async function buildPlan(idea: Issue, run: IdeaRun): Promise<Built> {
  const recorded = recordedPlan(idea.body);
  if (recorded === 'edited')
    return skipped(idea, 'the plan in the body does not match its revision');
  if (recorded !== 'none') return openPlan(idea, recorded, run, []);
  const drafted = await draftPlan(idea, run);
  if (!('items' in drafted)) return drafted;
  const { items, recorded: written } = drafted;
  if (written.idea.outcome === 'deferred') return written;
  return openPlan(await run.forge.issue(idea.number, 'issue'), items, run, written.effects);
}

async function openPlan(
  idea: Issue,
  items: PlanItem[],
  run: IdeaRun,
  prior: Effect[],
): Promise<Built> {
  const existing = await run.forge.labeledIssues(plannedLabel);
  const opened = await openItems(idea.number, items, existing, run.writer);
  const fresh = await run.forge.issue(idea.number, 'issue');
  const numbers = items.flatMap(({ key }) => opened.numbers.get(key) ?? []);
  const complete = numbers.length === items.length;
  const writes = [
    planSummaryWrite(fresh, items, opened.numbers),
    ...(complete ? plannedWrites(fresh, numbers) : []),
    ...(complete ? replacedWrites(idea.number, items, existing) : []),
  ];
  const done = complete
    ? { outcome: 'plan-opened' as const, issues: numbers }
    : partial(run, numbers, items.length);
  const step = await writeStep(fresh, writes, run, done);
  return { ...step, effects: [...prior, ...opened.effects, ...step.effects] };
}

function partial(run: IdeaRun, numbers: number[], total: number) {
  if (run.ctx.dryRun) return { outcome: 'planned' as const, issues: numbers };
  const reason = `${numbers.length} of ${total} planned issues are open; the rest open on later runs`;
  return { outcome: 'plan-partial' as const, issues: numbers, reason };
}

function skipped(idea: Issue, reason: string): Built {
  return { idea: { number: idea.number, outcome: 'skipped', reason }, effects: [] };
}
