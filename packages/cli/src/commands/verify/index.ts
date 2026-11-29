import {
  compareFeatures,
  decideVerify,
  diffReports,
  parseUnifiedDiff,
  readEvidence,
  readFeatures,
  seriesOf,
  transitionFindings,
  type DiffReport,
  type FileSystem,
  type Module,
  type Origin,
  type VerifyOutcome,
} from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { builtinModules } from '@tolva/modules';
import { exitCodes, type Command, type CommandContext } from '../../command.ts';
import { CliError } from '../../errors.ts';
import { originForge } from '../../forge.ts';
import { git } from '../../git.ts';
import { gitFileSystem } from '../../git-filesystem.ts';
import { fetchHistory, readHistory } from '../../history-store.ts';
import { loadPurpose } from '../../purpose.ts';
import { measure } from '../check/measure.ts';
import { budgetFor, originOf } from './origin.ts';
import { pickAgents } from './review/agents.ts';
import { runReview } from './review/review.ts';
import { withWorktree } from './review/worktree.ts';
import { verifyReport } from './report.ts';

export interface VerifyResult {
  number: number;
  head: string;
  base: string;
  origin: string;
  outcome: VerifyOutcome;
  quality: DiffReport;
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;
export type AgentPicker = typeof pickAgents;

const context = 'tolva/verify';
const marker = '<!-- tolva:verify -->';
const states = { pass: 'success', fail: 'failure', pending: 'pending' } as const;
const exits = { pass: exitCodes.ok, fail: exitCodes.negative, pending: exitCodes.waiting } as const;

export function verifyCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
) {
  const command: Command<VerifyResult> = {
    name: 'stage:verify',
    aliases: ['verify'],
    scope: 'github',
    summary: 'Judge a pull request head and post the verdict and report',
    options: { review: { type: 'boolean' } },
    run: (ctx) => verify(ctx, modules, forgeFor, agentsFor),
    render: (result) => verifyReport(result),
  };
  return command;
}

async function verify(
  ctx: CommandContext,
  modules: Module[],
  forgeFor: ForgeFactory,
  agentsFor: AgentPicker,
) {
  const number = pullNumber(ctx.positionals[0]);
  const root = ctx.cwd;
  const forge = await forgeFor(root, ctx.env);
  const pull = await forge.pullRequest(number);
  const { head, base } = await fetchRevisions(root, number, pull.baseRef, pull.headSha);
  const origin = originOf(pull);
  const { quality, features } = await measureChange(root, { head, base, origin }, modules, ctx);
  const diff = await git(root, ['diff', '--no-color', base, head]);
  const checks = (await forge.checks(head)).filter((check) => check.name !== context);
  const transition = transitionFindings(parseUnifiedDiff(diff), budgetFor(origin));
  const review = ctx.values.review
    ? await reviewChange(root, head, { ...pull, diff }, ctx, agentsFor)
    : undefined;
  const outcome = decideVerify({
    quality,
    checks,
    transition,
    features,
    ...(review && { review }),
  });
  const result = { number, head, base, origin, outcome, quality };
  return {
    result,
    effects: await publish(forge, result, ctx.dryRun),
    exitCode: exits[outcome.verdict],
  };
}

function pullNumber(value: string | undefined): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new CliError('usage: tolva stage:verify <pull request number>');
  }
  return number;
}

async function reviewChange(
  root: string,
  head: string,
  pull: { title: string; body: string; diff: string },
  ctx: CommandContext,
  agentsFor: AgentPicker,
) {
  const agents = agentsFor(ctx.config.owner?.agents?.order, ctx.system);
  return withWorktree(root, head, (cwd) => runReview({ ...agents, cwd, pull }));
}

async function fetchRevisions(root: string, number: number, baseRef: string, expected: string) {
  const ref = `refs/tolva/pull/${number}`;
  await git(root, ['fetch', '--quiet', 'origin', `+refs/pull/${number}/head:${ref}`, baseRef]);
  const head = (await git(root, ['rev-parse', ref])).trim();
  if (head !== expected)
    throw new CliError(`pull request ${number} moved to ${head.slice(0, 7)} while verifying`);
  const base = (await git(root, ['merge-base', `origin/${baseRef}`, head])).trim();
  return { head, base };
}

async function measureChange(
  root: string,
  { head, base, origin }: { head: string; base: string; origin: Origin },
  modules: Module[],
  ctx: CommandContext,
) {
  await fetchHistory(root);
  const history = seriesOf(await readHistory(root));
  const [headFs, baseFs] = await Promise.all([
    gitFileSystem(root, head),
    gitFileSystem(root, base),
  ]);
  const weights = (await loadPurpose(headFs))?.weights ?? {};
  const options = { modules, context: ctx, history, weights };
  const [after, before] = await Promise.all([measure(headFs, options), measure(baseFs, options)]);
  const [headFeatures, baseFeatures] = await Promise.all([
    featureState(headFs),
    featureState(baseFs),
  ]);
  return {
    quality: diffReports(before, after, base),
    features: compareFeatures(baseFeatures, headFeatures, origin),
  };
}

async function featureState(fs: FileSystem) {
  return { features: await readFeatures(fs), evidence: await readEvidence(fs) };
}

async function publish(forge: Forge, result: VerifyResult, dryRun: boolean) {
  const target = `#${result.number}@${result.head.slice(0, 7)}`;
  if (dryRun) {
    return [
      { kind: 'status', target, applied: false },
      { kind: 'comment', target: `#${result.number}`, applied: false },
    ];
  }
  const verdict = result.outcome.verdict;
  await forge.setStatus(result.head, context, states[verdict], `tolva: ${verdict}`);
  const url = await forge.upsertComment(result.number, marker, verifyReport(result));
  return [
    { kind: 'status', target, applied: true, ref: states[verdict] },
    { kind: 'comment', target: `#${result.number}`, applied: true, ref: url },
  ];
}
