import { withWorktree } from '../../../runtime/git/worktree.ts';
import { attemptBudget } from '../../../runtime/limits/budget.ts';
import { reviewLimits, type ReviewRequest } from './kinds.ts';
import { runPanelReview, type PanelReview } from './panel.ts';

/**
 * The code review as a panel of the members `request.panel` names (`AgentChoice`s resolved by the
 * picker), every call counted against the review's daily budget; undefined when fewer than two of
 * them are available.
 */
export async function panelCodeReview(request: ReviewRequest): Promise<PanelReview | undefined> {
  const { ctx, agentsFor, head, pull } = request;
  const picked = agentsFor(ctx);
  const panel = (request.panel ?? []).flatMap((choice) => picked.chosen?.(choice) ?? []);
  if (panel.length < 2) return undefined;
  const budget = attemptBudget(ctx, { repo: pull.repository ?? '', work: 'review' });
  return withWorktree(ctx.cwd, head, (cwd) =>
    runPanelReview({ panel, cwd, pull, budget, ...reviewLimits(request) }),
  );
}
