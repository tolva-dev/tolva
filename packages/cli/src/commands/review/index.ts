import { parseUnifiedDiff, selectReview, type ReviewOutcome } from '@tolva/core';
import type { Forge, PullRequestDetails } from '@tolva/forge';
import { pickAgents, type AgentPicker } from '../../agents.ts';
import { exitCodes, type Command, type CommandContext } from '../../command.ts';
import { CliError } from '../../errors.ts';
import { originForge } from '../../forge.ts';
import { git } from '../../git.ts';
import { withWorktree } from '../../worktree.ts';
import { fetchRevisions } from '../verify/gather.ts';
import { originOf } from '../verify/origin.ts';
import { reviewPost } from './publish.ts';
import { runReview } from './review.ts';

export type ReviewVerdict = 'pass' | 'fail' | 'skipped' | 'waiting' | 'error';

export interface ReviewResult {
  number: number;
  head: string;
  verdict: ReviewVerdict;
  reason?: string;
  outcome?: ReviewOutcome;
  url?: string;
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

export const reviewContext = 'tolva/review';
const blocking = new Set(['medium', 'high']);
const defaultBudgetMinutes = 20;
const exits = { pass: 0, fail: 1, skipped: 0, waiting: 3, error: 2 } as const;
const states = { pass: 'success', fail: 'failure', skipped: 'success', error: 'error' } as const;

export function reviewCommand(
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
) {
  const command: Command<ReviewResult> = {
    name: 'stage:review',
    aliases: ['review'],
    scope: 'github',
    summary: 'Review a pull request the gate passed, as an external reviewer would',
    options: { force: { type: 'boolean' } },
    run: (ctx) => review(ctx, forgeFor, agentsFor),
    render: (r) =>
      `#${r.number} @ ${r.head.slice(0, 7)}: ${r.verdict}${r.reason ? ` (${r.reason})` : ''}${r.url ? `\n${r.url}` : ''}`,
  };
  return command;
}

async function review(ctx: CommandContext, forgeFor: ForgeFactory, agentsFor: AgentPicker) {
  const number = Number(ctx.positionals[0]);
  if (!Number.isInteger(number) || number <= 0)
    throw new CliError('usage: tolva stage:review <pull request number>');
  const forge = await forgeFor(ctx.cwd, ctx.env);
  const pull = await forge.pullRequest(number);
  const waiting = ctx.values.force ? undefined : await notReady(forge, pull.headSha);
  if (waiting) return done({ number, head: pull.headSha, ...waiting }, []);
  const { head, base } = await fetchRevisions(ctx.cwd, number, pull.baseRef, pull.headSha);
  const diff = await git(ctx.cwd, ['diff', '--no-color', base, head]);
  const files = parseUnifiedDiff(diff);
  const decision = selectReview({ origin: originOf(pull), files, failedBefore: [] });
  if (!decision.run)
    return finish(
      ctx,
      forge,
      { number, head, verdict: 'skipped', reason: decision.reason ?? '' },
      files,
    );
  const outcome = await reviewWith(ctx, agentsFor, head, { ...pull, diff });
  const verdict: ReviewVerdict =
    outcome.status === 'error'
      ? 'error'
      : outcome.findings.some((f) => blocking.has(f.severity))
        ? 'fail'
        : 'pass';
  return finish(
    ctx,
    forge,
    { number, head, verdict, outcome, ...(outcome.error && { reason: outcome.error }) },
    files,
  );
}

async function notReady(
  forge: Forge,
  head: string,
): Promise<Pick<ReviewResult, 'verdict' | 'reason'> | undefined> {
  const checks = await forge.checks(head);
  const done = checks.some((c) => c.name === reviewContext && c.conclusion !== 'pending');
  if (done) return { verdict: 'skipped', reason: 'this head is already reviewed' };
  const gated = checks.some((c) => c.name === 'tolva/verify' && c.conclusion === 'success');
  return gated
    ? undefined
    : { verdict: 'waiting', reason: 'waiting for tolva/verify to pass on this head' };
}

async function reviewWith(
  ctx: CommandContext,
  agentsFor: AgentPicker,
  head: string,
  pull: Pick<PullRequestDetails, 'title' | 'body'> & { diff: string },
) {
  const agents = agentsFor(ctx.config.owner?.agents?.order, ctx.system);
  const minutes = ctx.config.repo?.review?.budgetMinutes ?? defaultBudgetMinutes;
  const deadline = Date.now() + minutes * 60_000;
  const context = { title: pull.title, body: pull.body, diff: pull.diff };
  return withWorktree(ctx.cwd, head, (cwd) =>
    runReview({ ...agents, cwd, pull: context, deadline }),
  );
}

async function finish(
  ctx: CommandContext,
  forge: Forge,
  result: ReviewResult,
  files: ReturnType<typeof parseUnifiedDiff>,
) {
  const state = states[result.verdict as keyof typeof states];
  const target = `#${result.number}@${result.head.slice(0, 7)}`;
  if (ctx.dryRun || !state)
    return done(result, state ? [{ kind: 'status', target, applied: false }] : []);
  await forge.setStatus(
    result.head,
    reviewContext,
    state,
    `tolva review: ${result.verdict}${result.reason ? ` (${result.reason})` : ''}`,
  );
  if (!result.outcome || result.outcome.status !== 'ran')
    return done(result, [{ kind: 'status', target, applied: true, ref: state }]);
  const post = reviewPost(result.outcome, files, result.verdict);
  const url = await forge.createReview(result.number, { commitId: result.head, ...post });
  const effects = [
    { kind: 'status', target, applied: true, ref: state },
    { kind: 'review', target: `#${result.number}`, applied: true, ref: url },
  ];
  return done({ ...result, url }, effects);
}

function done(
  result: ReviewResult,
  effects: { kind: string; target: string; applied: boolean; ref?: string }[],
) {
  return {
    result,
    effects,
    exitCode: exits[result.verdict] as (typeof exitCodes)[keyof typeof exitCodes],
  };
}
