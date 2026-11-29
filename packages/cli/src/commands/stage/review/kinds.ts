import { dependencyUpdates, type DiffFile, type ReviewOutcome } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { AgentPicker } from '../../../runtime/agents.ts';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { gatherFacts, upstreamSummary, type Runner } from './dependency/facts.ts';
import { dependencyPrompt, upstreamContext } from './dependency/prompt.ts';
import type { PullContext } from './prompts.ts';
import { runReview, type ReviewInput } from './review.ts';

export interface ReviewRequest {
  ctx: CommandContext;
  agentsFor: AgentPicker;
  forge: Forge;
  runner: Runner;
  head: string;
  pull: PullContext;
  files: DiffFile[];
}

const defaultBudgetMinutes = 20;

export function codeReview(request: ReviewRequest): Promise<ReviewOutcome> {
  return reviewWith(request, request.pull);
}

export async function dependencyReview(request: ReviewRequest): Promise<ReviewOutcome | undefined> {
  const updates = dependencyUpdates(request.files).slice(0, 5);
  if (updates.length === 0) return undefined;
  const { ctx, head, forge, runner, pull } = request;
  const facts = await Promise.all(
    updates.map((update) => gatherFacts(update, ctx.cwd, head, forge, runner)),
  );
  const context = { ...pull, diff: `${upstreamContext(facts)}\n\n${pull.diff}` };
  const extra = {
    prompt: dependencyPrompt(facts, pull.body),
    confirmed: facts.flatMap((fact) => fact.findings),
  };
  const outcome = await reviewWith(request, context, extra);
  return { ...outcome, upstream: facts.map(upstreamSummary) };
}

async function reviewWith(
  { ctx, agentsFor, head }: ReviewRequest,
  pull: PullContext,
  extra: Pick<ReviewInput, 'prompt' | 'confirmed'> = {},
) {
  const agents = agentsFor(ctx);
  const minutes = ctx.config.repo?.review?.budgetMinutes ?? defaultBudgetMinutes;
  const deadline = Date.now() + minutes * 60_000;
  return withWorktree(ctx.cwd, head, (cwd) =>
    runReview({ ...agents, cwd, pull, deadline, ...extra }),
  );
}
