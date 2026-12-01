import { declinedDetail } from '../../../runtime/edits/notes.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { plannedProposal } from '../../../runtime/writer/proposal.ts';
import { implementContext, type ImplementContext } from './implement-context.ts';
import { implementIn, implementType, type ImplementEdit } from './implement-edit.ts';
import { recipeSettings } from '../../../runtime/recipes/settings.ts';
import { blockedOn, proposeImplementation } from './implement-propose.ts';
import { idsOf, type Implementation, type ImplementRun } from './implement-run.ts';
import { implementBranch, type PlannedIssue } from './planned-issue.ts';

/**
 * Implements one planned issue in a worktree of the default branch head: one `implement-plan`
 * edit, then a pull request when the checks pass, a comment when the agent is blocked, and only
 * the run log otherwise. A dry run plans the pull request without calling the agent.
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
  const choice = recipeSettings(run.ctx, implementType).agents['implement-plan'];
  const edit = {
    ctx: run.ctx,
    repo: run.repo,
    agent: run.agent(choice),
    isTest: await run.isTest(),
  };
  return withWorktree(run.ctx.cwd, await run.head(), async (path) =>
    settle(path, context, await implementIn(path, context, edit), run),
  );
}

async function settle(
  path: string,
  context: ImplementContext,
  edit: ImplementEdit,
  run: ImplementRun,
): Promise<Implementation> {
  const ids = idsOf(context.planned);
  if (edit.status === 'passed') return proposeImplementation(path, context, edit, run);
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
