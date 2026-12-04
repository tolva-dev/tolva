import { runTask } from '@tolva/agents';
import { plannedLabel, renderWrite, type WriteOf } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { intentRules } from '../../../runtime/config/intents.ts';
import { dailyBudgetLimit, taskBudget } from '../../../runtime/limits/budget.ts';
import { recipeSettings } from '../../../runtime/recipes/settings.ts';
import { judgmentEvents } from '../../../runtime/stage/judgment-events.ts';
import type { Built } from './approved.ts';
import { writeStep } from './approved.ts';
import type { IdeaRun } from './idea.ts';
import { defaultMaxDiffBudget } from './plan-checks.ts';
import { planContext, type PlanContextBounds } from './plan-context.ts';
import { earlierItems } from './plan-earlier.ts';
import { planIn, type PlanItem } from './plan-summary.ts';
import { planTask } from './plan-task.ts';
import { planVerdict } from './plan-verdict.ts';
import { planSummaryWrite } from './plan-writes.ts';
import { buildWork } from './round.ts';
import { recordedSpec, type SpecDraft } from './spec-draft.ts';

/**
 * Drafts a goal idea's plan with one `plan-spec` call under the day's budget and records it in
 * the running summary before any issue is opened, so a later run opens the same plan.
 */
export async function draftPlan(
  idea: Issue,
  run: IdeaRun,
): Promise<Built | { items: PlanItem[]; recorded: Built }> {
  const spec = recordedSpec(idea.body);
  if (!spec)
    return stopped(idea, 'skipped', 'the spec draft in the body does not match its revision');
  const limited = dailyBudgetLimit(run.ctx, { repo: run.repo, work: buildWork });
  if (limited) return stopped(idea, 'deferred', limited);
  const verdict = await callPlan(idea, spec, run);
  if (!verdict.ok) return stopped(idea, verdict.outcome, verdict.reason);
  const items = asWritten(idea, verdict.items);
  const recorded = await writeStep(idea, [planSummaryWrite(idea, items)], run, {
    outcome: 'planned',
  });
  return { items, recorded };
}

/** One `plan-spec` call on the spec, its events recorded, and its verdict. */
async function callPlan(idea: Issue, spec: { draft: SpecDraft; spec: string }, run: IdeaRun) {
  const scope = { repo: run.repo, work: buildWork };
  const head = await run.head();
  const comments = await run.forge.issueComments(idea.number, 'issue');
  const revision = { draft: spec.draft, revision: spec.spec };
  const bounds = await planBounds(idea, run);
  const context = await planContext((await run.model()).fs, idea, revision, comments, bounds);
  const budget = taskBudget(run.ctx, 'plan-spec', scope);
  const task = planTask(context, { repository: run.repo, head, budget });
  const outcome = await runTask(run.agent(), task, { cwd: run.ctx.cwd });
  const caps = Object.fromEntries(
    bounds.workTypes.map(({ id, maxDiffBudget }) => [id, maxDiffBudget]),
  );
  const verdict = planVerdict(outcome, spec.draft, { caps, ...bounds.earlier });
  const where = { repo: run.repo, number: idea.number, version: head, stage: buildWork };
  const events = judgmentEvents(where, outcome, verdict, intentRules(run.ctx.config));
  events.forEach(run.ctx.events.record);
  return verdict;
}

/** The registered work types, the budget cap, and what an earlier plan of the idea left. */
async function planBounds(idea: Issue, run: IdeaRun): Promise<PlanContextBounds> {
  const [registry, labeled] = await Promise.all([
    run.registry(),
    run.forge.labeledIssues(plannedLabel),
  ]);
  const workTypes = registry.workTypes.map(({ id, summary }) => {
    const maxDiffBudget = recipeSettings(run.ctx, id).diffLines ?? defaultMaxDiffBudget;
    return { id, summary, maxDiffBudget };
  });
  return { workTypes, earlier: earlierItems(idea.number, labeled) };
}

/** Pure: the plan as it reads back once written: the writer renders the summary on its way out. */
export function asWritten(idea: Issue, items: readonly PlanItem[]): PlanItem[] {
  const write = renderWrite(planSummaryWrite(idea, items)) as WriteOf<'discussion-summary'>;
  return planIn(write.payload.body) ?? [...items];
}

function stopped(idea: Issue, outcome: 'skipped' | 'failed' | 'deferred', reason: string): Built {
  return { idea: { number: idea.number, outcome, reason }, effects: [] };
}
