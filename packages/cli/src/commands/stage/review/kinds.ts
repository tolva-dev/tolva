import {
  dependencyUpdates,
  type DependencyUpdate,
  type DependencyUpdateReader,
  type DiffFile,
  type ReviewOutcome,
} from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import type { AgentChoice, AgentsFor } from '@tolva/runtime/agents.ts';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { gitOrUndefined } from '@tolva/runtime/git/git.ts';
import { withWorktree } from '@tolva/runtime/git/worktree.ts';
import { taskBudgets, type TaskBudgets } from '@tolva/runtime/limits/budget.ts';
import { withinWork } from '@tolva/runtime/limits/work.ts';
import type { RecipeSettings } from '@tolva/runtime/recipes/settings.ts';
import { withContents } from '@tolva/runtime/dependencies/contents.ts';
import { gatherFacts, upstreamSummary, type Runner } from './dependency/facts.ts';
import type { Fetcher } from './dependency/fetch.ts';
import { dependencyAttachments, upstreamContext } from './dependency/prompt.ts';
import type { PullContext } from './prompts.ts';
import { runReview, type ReviewInput } from './review.ts';

export interface ReviewRequest {
  ctx: CommandContext;
  agentsFor: AgentsFor;
  forge: ForgeView;
  runner: Runner;
  fetcher: Fetcher;
  head: string;
  /** The merge base the diff starts from, for readers that compare whole files. */
  base: string;
  pull: PullContext;
  files: DiffFile[];
  /** The registered readers of dependency updates, from ecosystems and CI providers. */
  readers: readonly DependencyUpdateReader[];
  /** The agents that review the code as a panel; one reviewer and one refuter when omitted. */
  panel?: AgentChoice[] | undefined;
  /** The pull request's work type settings: guidance and the work's budget for every call. */
  settings?: RecipeSettings | undefined;
}

export function codeReview(request: ReviewRequest): Promise<ReviewOutcome> {
  return reviewWith(request, request.pull);
}

export async function dependencyReview(request: ReviewRequest): Promise<ReviewOutcome | undefined> {
  const { ctx, base, head } = request;
  const files = await withContents(request.files, { root: ctx.cwd, base, head });
  const updates = dependencyUpdates(files, request.readers).slice(0, 5);
  if (updates.length === 0) return undefined;
  const facts = await Promise.all(updates.map((update) => factsOf(update, request)));
  const { pull } = request;
  const context = { ...pull, diff: `${upstreamContext(facts)}\n\n${pull.diff}` };
  const extra = {
    kind: 'dependency-review' as const,
    attachments: dependencyAttachments(facts, pull.body),
    confirmed: facts.flatMap((fact) => fact.findings),
  };
  const outcome = await reviewWith(request, context, extra);
  return { ...outcome, upstream: facts.map(upstreamSummary) };
}

function factsOf(
  update: DependencyUpdate,
  { ctx, head, forge, runner, fetcher, readers }: ReviewRequest,
) {
  const reader = readers.find((each) => each.ecosystem === update.ecosystem);
  if (!reader) throw new Error(`no reader for ${update.ecosystem} updates`);
  const scope = { root: ctx.cwd, head, ignore: readers.flatMap((each) => each.ignore ?? []) };
  return gatherFacts(update, reader, scope, {
    run: runner,
    compare: (slug, from, to) => forge.compare(slug, from, to),
    fetch: fetcher,
    read: (path) => gitOrUndefined(ctx.cwd, ['show', `${head}:${path}`]),
  });
}

async function reviewWith(
  request: ReviewRequest,
  pull: PullContext,
  extra: Pick<ReviewInput, 'kind' | 'attachments' | 'confirmed'> = {},
) {
  const { ctx, agentsFor, head } = request;
  const agents = agentsFor(ctx);
  const maxCalls = request.settings?.budget.calls;
  return withWorktree(ctx.cwd, head, (cwd) =>
    runReview({ ...agents, cwd, pull, ...reviewLimits(request), ...extra, maxCalls }),
  );
}

/**
 * Each review call's budget, its cost capped by the work type's budget, the deadline the whole
 * review shares, and the work type's guidance.
 */
export function reviewLimits({ ctx, pull, settings }: ReviewRequest) {
  const daily = taskBudgets(ctx, { repo: pull.repository ?? '', work: 'review' });
  const budgets: TaskBudgets = (kind) => withinWork(daily(kind), settings?.budget ?? {});
  const { timeoutMs } = budgets('review');
  return {
    budgets,
    ...(timeoutMs !== undefined && { deadline: Date.now() + timeoutMs }),
    ...(settings?.guidance && { guidance: settings.guidance }),
  };
}
