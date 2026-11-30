import type { RuntimeOutcome, SmokeOutcome } from '@tolva/core';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { gitFileSystem } from '../../../../runtime/git/git-filesystem.ts';
import { toolEnv } from '../../../../runtime/tools/env.ts';
import { readClaimCases, type PlannedCases } from './cases.ts';
import type { RunOptions } from './run.ts';
import { runOnHeadAndBase, type BothRuns, type Declared, type RuntimeRevisions } from './runs.ts';

export type { RuntimeRevisions } from './runs.ts';

export interface RuntimeOutcomes {
  /** `undefined` when the base branch declares no claim cases. */
  runtime?: RuntimeOutcome;
  /** `undefined` when the base branch declares no smoke checks. */
  smoke?: SmokeOutcome;
}

export const defaultCaseTimeoutSeconds = 60;

type Runs = BothRuns | { status: 'skipped'; reason: string };

/**
 * Claim cases and smoke checks declared on the base branch, run against the head, and against the
 * base where a change between the two is what counts.
 */
export async function verifyRuntime(
  ctx: CommandContext,
  revisions: RuntimeRevisions,
): Promise<RuntimeOutcomes> {
  const planned = await readClaimCases(await gitFileSystem(ctx.cwd, revisions.policy));
  const smoke = ctx.config.repo?.verify?.runtime?.smoke ?? [];
  const runs = await runDeclared(ctx, revisions, { cases: planned.cases, smoke });
  const hasClaims = planned.cases.length > 0 || planned.notes.length > 0;
  return {
    ...(hasClaims && { runtime: claimOutcome(runs, planned) }),
    ...(smoke.length > 0 && { smoke: smokeOutcome(runs) }),
  };
}

async function runDeclared(
  ctx: CommandContext,
  revisions: RuntimeRevisions,
  declared: Declared,
): Promise<Runs> {
  const reason = trustReason(ctx);
  if (reason) return { status: 'skipped', reason };
  return runOnHeadAndBase(ctx.cwd, revisions, declared, runOptions(ctx));
}

function trustReason(ctx: CommandContext): string | undefined {
  if (ctx.values.ci === true || ctx.config.owner?.runtime?.local === true) return undefined;
  return 'running pull request code on this machine needs `runtime.local: true` in the owner config';
}

function claimOutcome(runs: Runs, planned: PlannedCases): RuntimeOutcome {
  const { notes } = planned;
  const skipped = (reason: string) => ({ status: 'skipped' as const, reason, claims: [], notes });
  if (planned.cases.length === 0) return skipped('no claim case names a claim of its feature');
  return runs.status === 'ran'
    ? { status: 'ran', claims: runs.claims, notes }
    : skipped(runs.reason);
}

function smokeOutcome(runs: Runs): SmokeOutcome {
  if (runs.status === 'ran') return { status: 'ran', checks: runs.smoke };
  return { status: 'skipped', reason: runs.reason, checks: [] };
}

function runOptions(ctx: CommandContext): RunOptions {
  const runtime = ctx.config.repo?.verify?.runtime;
  return {
    env: toolEnv(ctx.env, [ctx.cwd]),
    ...(runtime?.setup && { setup: runtime.setup }),
    timeoutSeconds: runtime?.timeoutSeconds ?? defaultCaseTimeoutSeconds,
  };
}
