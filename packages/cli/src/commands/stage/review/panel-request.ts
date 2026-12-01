import type { Spent } from '@tolva/core';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { attemptBudget } from '../../../runtime/limits/budget.ts';
import { overWorkBudget } from '../../../runtime/limits/work.ts';
import { reviewLimits, type ReviewRequest } from './kinds.ts';
import { runPanelReview, type PanelReview } from './panel.ts';

/**
 * The code review as a panel of the members `request.panel` names (`AgentChoice`s resolved by the
 * picker), every call counted against the review's daily budget; undefined when fewer than two of
 * them are available. With a work type, its budget bounds the whole panel too.
 */
export async function panelCodeReview(request: ReviewRequest): Promise<PanelReview | undefined> {
  const { ctx, agentsFor, head, pull } = request;
  const picked = agentsFor(ctx);
  const panel = (request.panel ?? []).flatMap((choice) => picked.chosen?.(choice) ?? []);
  if (panel.length < 2) return undefined;
  const daily = attemptBudget(ctx, { repo: pull.repository ?? '', work: 'review' });
  const limit = request.settings?.budget ?? {};
  const budget = (cost: Spent) => daily(cost) ?? overWorkBudget(limit, none, cost);
  return withWorktree(ctx.cwd, head, (cwd) =>
    runPanelReview({ panel, cwd, pull, budget, ...reviewLimits(request) }),
  );
}

const none: Spent = { calls: 0, costUsd: 0 };
