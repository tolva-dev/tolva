import { declinedDetail } from '../../../runtime/edits/notes.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { recipeResultOn } from '../../../runtime/recipes/evidence/collect.ts';
import { plannedProposal } from '../../../runtime/writer/proposal.ts';
import { budgetOf, overBudget, replan } from './implement-budget.ts';
import { classifyPlanned, type Classified } from './implement-classify.ts';
import { implementContext, type ImplementContext } from './implement-context.ts';
import { implementIn, type ImplementResult } from './implement-edit.ts';
import { signalProbe } from '../improve/fix-checks.ts';
import { blockedOn, proposeImplementation } from './implement-propose.ts';
import { idsOf, type Implementation, type ImplementRun } from './implement-run.ts';
import { implementBranch, type PlannedIssue } from './planned-issue.ts';

/**
 * Implements one planned issue in a worktree of the default branch head: classifies it, runs its
 * work type's recipe, then opens a pull request when the recipe passes within the item's diff
 * budget, sends the idea back to planning when it went over, comments when the agent is blocked,
 * and records only the run log otherwise. A dry run plans the pull request without an agent.
 */
export async function implementIssue(
  planned: PlannedIssue,
  run: ImplementRun,
): Promise<Implementation> {
  if (run.ctx.dryRun)
    return {
      round: { ...idsOf(planned), outcome: 'planned' },
      effects: plannedProposal(implementBranch(planned.idea, planned.key)),
    };
  const idea = await run.forge.issue(planned.idea);
  const context = await implementContext((await run.model()).fs, planned, idea);
  const classified = await classifyPlanned(context, run);
  const signals = signalProbe(run.ctx, (await run.registry()).modules);
  const edit = {
    ctx: run.ctx,
    repo: run.repo,
    agent: run.agent,
    isTest: await run.isTest(),
    signals,
  };
  const head = await run.head();
  const done = await withWorktree(
    run.ctx.cwd,
    head,
    async (path) => {
      const implemented = await implementIn(path, context, edit, classified);
      const settled = await settle(path, { context, classified }, implemented, run);
      if (settled.round.outcome !== 'opened') recordUnopened(run, planned, head, implemented);
      return settled;
    },
    { dependencies: true },
  );
  const typed = {
    workType: classified.classification.workType,
    recipe: classified.doable.recipe.id,
  };
  return { ...done, round: { ...done.round, ...typed } };
}

/** The recipe's evidence of a run that opened no pull request, on the planned issue. */
function recordUnopened(
  run: ImplementRun,
  planned: PlannedIssue,
  head: string,
  { evidence }: ImplementResult,
) {
  const subject = { kind: 'issue' as const, number: planned.issue.number };
  run.ctx.events.record(recipeResultOn(run.repo, { subject, version: head }, evidence));
}

async function settle(
  path: string,
  { context, classified }: { context: ImplementContext; classified: Classified },
  { edit, evidence }: ImplementResult,
  run: ImplementRun,
): Promise<Implementation> {
  const ids = idsOf(context.planned);
  if (edit.status === 'passed') {
    const budget = budgetOf(context.planned, classified.settings.diffLines);
    const over = await overBudget(path, budget, await run.isTest());
    if (over) return replan(context, over, run);
    const typed = {
      classification: classified.classification,
      recipe: classified.doable.recipe.id,
    };
    return proposeImplementation(path, context, { edit, evidence }, run, typed);
  }
  if (edit.status === 'rejected') {
    const outcome = edit.refused ? 'refused' : 'rejected';
    return { round: { ...ids, outcome, reason: edit.detail }, effects: [] };
  }
  if (edit.status === 'failed')
    return { round: { ...ids, outcome: 'failed', reason: edit.detail }, effects: [] };
  if (edit.status === 'blocked') return blockedOn(context, edit.report, run);
  return {
    round: { ...ids, outcome: 'declined', reason: declinedDetail(edit.report) },
    effects: [],
  };
}
