import { withWorktree } from '../../../runtime/git/worktree.ts';
import { attemptBudget } from '../../../runtime/limits/budget.ts';
import { reviewLimits, type ReviewRequest } from './kinds.ts';
import { runPanelReview, type PanelReview } from './panel.ts';

/**
 * The code review as a panel of the first `request.panel` available agents, every call counted
 * against the review's daily budget; undefined when fewer than two agents are available.
 */
export async function panelCodeReview(request: ReviewRequest): Promise<PanelReview | undefined> {
  const { ctx, agentsFor, head, pull } = request;
  const panel = (agentsFor(ctx).panel ?? []).slice(0, request.panel ?? 1);
  if (panel.length < 2) return undefined;
  const budget = attemptBudget(ctx, { repo: pull.repository ?? '', work: 'review' });
  return withWorktree(ctx.cwd, head, (cwd) =>
    runPanelReview({ panel, cwd, pull, budget, ...reviewLimits(request) }),
  );
}
