import type {
  DifferentialOutcome,
  FileSystem,
  RuntimeResults,
  RuntimeOutcome,
  SmokeOutcome,
} from '@tolva/core';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { gitFileSystem } from '../../../../runtime/git/git-filesystem.ts';
import { readClaimCases } from './cases.ts';
import { planDifferential, withScratch } from './differential-plan.ts';
import { runOptions } from './options.ts';
import { claimOutcome, differentialOutcome, smokeOutcome, type Runs } from './outcomes.ts';
import { runtimeResults } from './results.ts';
import { runOnHeadAndBase, type Declared, type RuntimeRevisions } from './runs.ts';

export type { RuntimeRevisions } from './runs.ts';

export interface RuntimeOutcomes {
  /** `undefined` when the base branch declares no claim cases. */
  runtime?: RuntimeOutcome;
  /** `undefined` when the base branch declares no smoke checks. */
  smoke?: SmokeOutcome;
  /** `undefined` when the base branch declares no differential checks. */
  differential?: DifferentialOutcome;
}

export interface RuntimeVerification {
  outcomes: RuntimeOutcomes;
  /** What the run log records; `undefined` when nothing was allowed to run. */
  results?: RuntimeResults;
}

/**
 * Claim cases, smoke checks, and differential checks declared on the base branch, run against the
 * head, and against the base where a change between the two is what counts.
 */
export async function verifyRuntime(
  ctx: CommandContext,
  revisions: RuntimeRevisions,
): Promise<RuntimeVerification> {
  const policy = await gitFileSystem(ctx.cwd, revisions.policy);
  const declaredRuntime = ctx.config.repo?.verify?.runtime;
  const planned = await readClaimCases(policy);
  const smoke = declaredRuntime?.smoke ?? [];
  const checks = declaredRuntime?.differential ?? [];
  const differential = await planDifferential(policy, checks);
  const declared = { cases: planned.cases, smoke, differential: differential.runs };
  const runs = await runDeclared(ctx, revisions, declared, policy);
  const hasClaims = planned.cases.length > 0 || planned.notes.length > 0;
  const outcomes = {
    ...(hasClaims && { runtime: claimOutcome(runs, planned) }),
    ...(smoke.length > 0 && { smoke: smokeOutcome(runs) }),
    ...(checks.length > 0 && { differential: differentialOutcome(runs, differential) }),
  };
  return { outcomes, ...(runs.status !== 'skipped' && { results: runtimeResults(runs) }) };
}

async function runDeclared(
  ctx: CommandContext,
  revisions: RuntimeRevisions,
  declared: Declared,
  policy: FileSystem,
): Promise<Runs> {
  const reason = trustReason(ctx);
  if (reason) return { status: 'skipped', reason };
  const options = runOptions(ctx);
  if (declared.differential.length === 0)
    return runOnHeadAndBase(ctx.cwd, revisions, declared, options);
  return withScratch(policy, declared.differential, (scratch) =>
    runOnHeadAndBase(ctx.cwd, revisions, declared, { ...options, scratch }),
  );
}

function trustReason(ctx: CommandContext): string | undefined {
  if (ctx.values.ci === true || ctx.config.owner?.runtime?.local === true) return undefined;
  return 'running pull request code on this machine needs `runtime.local: true` in the owner config';
}
