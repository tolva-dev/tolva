import { decideVerify, selectReview, type ReviewOutcome, type VerifyOutcome } from '@tolva/core';
import type { AgentPicker } from '../../../agents.ts';
import type { CommandContext } from '../../../command.ts';
import { withWorktree } from '../../../worktree.ts';
import type { Change } from '../gather.ts';
import { runReview } from './review.ts';

const defaultBudgetMinutes = 20;

export async function maybeReview(ctx: CommandContext, change: Change, agentsFor: AgentPicker) {
  const mode = ctx.config.repo?.verify?.review ?? 'auto';
  const requested = ctx.values.review === true || mode === 'always';
  if (!requested) return undefined;
  const failedBefore = failedChecks(decideVerify(change.inputs));
  const decision = selectReview({ origin: change.origin, files: change.files, failedBefore });
  if (!decision.run) return skipped(decision.reason ?? 'not needed');
  const agents = agentsFor(ctx.config.owner?.agents?.order, ctx.system);
  const pull = { title: change.pull.title, body: change.pull.body, diff: change.diff };
  const minutes = ctx.config.repo?.verify?.budgetMinutes ?? defaultBudgetMinutes;
  const deadline = Date.now() + minutes * 60_000;
  return withWorktree(ctx.cwd, change.head, (cwd) => runReview({ ...agents, cwd, pull, deadline }));
}

function failedChecks(outcome: VerifyOutcome): string[] {
  const statuses = {
    CI: outcome.ci.status,
    indicators: outcome.indicators.status,
    transition: outcome.transition.status,
    features: outcome.features?.status,
  };
  return Object.entries(statuses).flatMap(([name, status]) => (status === 'fail' ? [name] : []));
}

function skipped(reason: string): ReviewOutcome {
  return { status: 'skipped', reviewer: '', refuter: '', findings: [], refuted: 0, reason };
}
