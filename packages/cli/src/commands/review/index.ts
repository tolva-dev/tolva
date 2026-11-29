import { parseUnifiedDiff, selectReview, type DiffFile, type ReviewOutcome } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { pickAgents, type AgentPicker } from '../../agents.ts';
import type { Command, CommandContext, ExitCode } from '../../command.ts';
import { CliError } from '../../errors.ts';
import { originForge } from '../../forge.ts';
import { git } from '../../git.ts';
import { fetchRevisions } from '../verify/gather.ts';
import { originOf } from '../verify/origin.ts';
import { defaultRunner, type Runner } from './dependency/facts.ts';
import { codeReview, dependencyReview } from './kinds.ts';
import { reviewPost } from './publish.ts';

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
const exits: Record<ReviewVerdict, ExitCode> = {
  pass: 0,
  fail: 1,
  skipped: 0,
  waiting: 3,
  error: 2,
};
const states = { pass: 'success', fail: 'failure', skipped: 'success', error: 'error' } as const;

export function reviewCommand(
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
  runner: Runner = defaultRunner,
) {
  const command: Command<ReviewResult> = {
    name: 'stage:review',
    aliases: ['review'],
    scope: 'github',
    summary: 'Review a pull request the gate passed, as an external reviewer would',
    options: { force: { type: 'boolean' } },
    run: (ctx) => review(ctx, forgeFor, agentsFor, runner),
    render: (r) =>
      `#${r.number} @ ${r.head.slice(0, 7)}: ${r.verdict}${r.reason ? ` (${r.reason})` : ''}${r.url ? `\n${r.url}` : ''}`,
  };
  return command;
}

async function review(
  ctx: CommandContext,
  forgeFor: ForgeFactory,
  agentsFor: AgentPicker,
  runner: Runner,
) {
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
  const skip = (reason: string) =>
    finish(ctx, forge, { number, head, verdict: 'skipped', reason }, files);
  const decision = selectReview({ origin: originOf(pull), files, failedBefore: [] });
  if (!decision.run) return skip(decision.reason ?? '');
  const request = {
    ctx,
    agentsFor,
    forge,
    runner,
    head,
    pull: { title: pull.title, body: pull.body, diff },
    files,
  };
  const outcome =
    originOf(pull) === 'dependency' ? await dependencyReview(request) : await codeReview(request);
  if (!outcome) return skip('no npm or GitHub Actions update found');
  const verdict = verdictOf(outcome);
  return finish(
    ctx,
    forge,
    { number, head, verdict, outcome, ...(outcome.error && { reason: outcome.error }) },
    files,
  );
}

function verdictOf(outcome: ReviewOutcome): ReviewVerdict {
  if (outcome.status === 'error') return 'error';
  return outcome.findings.some((finding) => blocking.has(finding.severity)) ? 'fail' : 'pass';
}

async function notReady(
  forge: Forge,
  head: string,
): Promise<Pick<ReviewResult, 'verdict' | 'reason'> | undefined> {
  const checks = await forge.checks(head);
  if (checks.some((c) => c.name === reviewContext && c.conclusion !== 'pending')) {
    return { verdict: 'skipped', reason: 'this head is already reviewed' };
  }
  const gated = checks.some((c) => c.name === 'tolva/verify' && c.conclusion === 'success');
  return gated
    ? undefined
    : { verdict: 'waiting', reason: 'waiting for tolva/verify to pass on this head' };
}

async function finish(ctx: CommandContext, forge: Forge, result: ReviewResult, files: DiffFile[]) {
  const state = states[result.verdict as keyof typeof states];
  const target = `#${result.number}@${result.head.slice(0, 7)}`;
  if (ctx.dryRun || !state)
    return done(result, state ? [{ kind: 'status', target, applied: false }] : []);
  const description = `tolva review: ${result.verdict}${result.reason ? ` (${result.reason})` : ''}`;
  await forge.setStatus(result.head, reviewContext, state, description);
  const status = { kind: 'status', target, applied: true, ref: state };
  if (result.outcome?.status !== 'ran') return done(result, [status]);
  const url = await forge.createReview(result.number, {
    commitId: result.head,
    ...reviewPost(result.outcome, files, result.verdict),
  });
  return done({ ...result, url }, [
    status,
    { kind: 'review', target: `#${result.number}`, applied: true, ref: url },
  ]);
}

function done(
  result: ReviewResult,
  effects: { kind: string; target: string; applied: boolean; ref?: string }[],
) {
  return { result, effects, exitCode: exits[result.verdict] };
}
