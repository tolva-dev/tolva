import {
  compareFeatures,
  diffReports,
  parseUnifiedDiff,
  readEvidence,
  readFeatures,
  seriesOf,
  transitionFindings,
  type FileSystem,
  type Module,
  type Origin,
} from '@tolva/core';
import type { Forge, PullRequestDetails } from '@tolva/forge';
import type { CommandContext } from '../../command.ts';
import { CliError } from '../../errors.ts';
import { git } from '../../git.ts';
import { gitFileSystem } from '../../git-filesystem.ts';
import { fetchHistory, readHistory } from '../../history-store.ts';
import { loadPurpose } from '../../purpose.ts';
import { measure } from '../check/measure.ts';
import { budgetFor, originOf } from './origin.ts';

export const statusContext = 'tolva/verify';

export type Change = Awaited<ReturnType<typeof gatherChange>>;

export async function gatherChange(
  ctx: CommandContext,
  forge: Forge,
  number: number,
  modules: Module[],
) {
  const root = ctx.cwd;
  const pull = await forge.pullRequest(number);
  const { head, base } = await fetchRevisions(root, number, pull.baseRef, pull.headSha);
  const origin = originOf(pull);
  const { quality, features } = await measureChange(root, { head, base, origin }, modules, ctx);
  const diff = await git(root, ['diff', '--no-color', base, head]);
  const files = parseUnifiedDiff(diff);
  const checks = await settledChecks(forge, head, waitSeconds(ctx.values.wait));
  const transition = transitionFindings(files, budgetFor(origin));
  return {
    pull: pull as PullRequestDetails,
    head,
    base,
    origin,
    diff,
    files,
    inputs: { quality, checks, transition, features },
  };
}

const pollSeconds = 15;

async function settledChecks(forge: Forge, head: string, wait: number) {
  const deadline = Date.now() + wait * 1000;
  for (;;) {
    const checks = (await forge.checks(head)).filter((check) => check.name !== statusContext);
    if (!checks.some((check) => check.conclusion === 'pending') || Date.now() >= deadline)
      return checks;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(pollSeconds * 1000, deadline - Date.now())),
    );
  }
}

function waitSeconds(value: unknown): number {
  if (value === undefined) return 0;
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 0)
    throw new CliError('--wait must be a number of seconds');
  return seconds;
}

async function fetchRevisions(root: string, number: number, baseRef: string, expected: string) {
  const ref = `refs/tolva/pull/${number}`;
  await git(root, ['fetch', '--quiet', 'origin', `+refs/pull/${number}/head:${ref}`, baseRef]);
  const head = (await git(root, ['rev-parse', ref])).trim();
  if (head !== expected) {
    throw new CliError(`pull request ${number} moved to ${head.slice(0, 7)} while verifying`);
  }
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
