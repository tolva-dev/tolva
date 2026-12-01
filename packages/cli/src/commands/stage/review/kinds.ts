import {
  dependencyUpdates,
  type DependencyUpdate,
  type DependencyUpdateReader,
  type DiffFile,
  type ReviewOutcome,
} from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import type { AgentChoice, AgentsFor } from '../../../runtime/agents.ts';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { taskBudgets } from '../../../runtime/limits/budget.ts';
import { withContents } from './dependency/contents.ts';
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
  });
}

async function reviewWith(
  request: ReviewRequest,
  pull: PullContext,
  extra: Pick<ReviewInput, 'kind' | 'attachments' | 'confirmed'> = {},
) {
  const { ctx, agentsFor, head } = request;
  const agents = agentsFor(ctx);
  return withWorktree(ctx.cwd, head, (cwd) =>
    runReview({ ...agents, cwd, pull, ...reviewLimits(request), ...extra }),
  );
}

/** Each review call's budget, and the deadline the whole review shares. */
export function reviewLimits({ ctx, pull }: ReviewRequest) {
  const budgets = taskBudgets(ctx, { repo: pull.repository ?? '', work: 'review' });
  const { timeoutMs } = budgets('review');
  return { budgets, ...(timeoutMs !== undefined && { deadline: Date.now() + timeoutMs }) };
}
