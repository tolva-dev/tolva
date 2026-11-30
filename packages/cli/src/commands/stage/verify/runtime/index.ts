import type { CaseResult, ClaimCheck, RuntimeOutcome } from '@tolva/core';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { gitFileSystem } from '../../../../runtime/git/git-filesystem.ts';
import { toolEnv } from '../../../../runtime/tools/env.ts';
import { readClaimCases, type PlannedCase, type PlannedCases } from './cases.ts';
import { runCasesAt, type RunOptions } from './run.ts';

export interface RuntimeRevisions {
  /** Where the cases are read from: the base branch, never the pull request. */
  policy: string;
  head: string;
  base: string;
}

export const defaultCaseTimeoutSeconds = 60;

/**
 * Claim cases declared on the base branch, run against the head (and the base for `goal`
 * features); `undefined` when the base declares none.
 */
export async function verifyRuntime(
  ctx: CommandContext,
  revisions: RuntimeRevisions,
): Promise<RuntimeOutcome | undefined> {
  const planned = await readClaimCases(await gitFileSystem(ctx.cwd, revisions.policy));
  if (planned.cases.length === 0 && planned.notes.length === 0) return undefined;
  const reason = skipReason(ctx, planned);
  if (reason) return skipped(planned, reason);
  return runPlanned(ctx, revisions, planned);
}

function skipReason(ctx: CommandContext, planned: PlannedCases): string | undefined {
  if (planned.cases.length === 0) return 'no claim case names a claim of its feature';
  if (ctx.values.ci === true || ctx.config.owner?.runtime?.local === true) return undefined;
  return 'running pull request code on this machine needs `runtime.local: true` in the owner config';
}

async function runPlanned(ctx: CommandContext, revisions: RuntimeRevisions, planned: PlannedCases) {
  const options = runOptions(ctx);
  const at = (revision: string, cases: PlannedCase[]) =>
    runCasesAt(ctx.cwd, revision, cases.map(caseOf), options);
  const head = await at(revisions.head, planned.cases);
  if (head.status === 'setup-failed') return skipped(planned, `on the head, ${head.reason}`);
  const goals = planned.cases.filter((c) => c.status === 'goal');
  const base = goals.length > 0 ? await at(revisions.base, goals) : undefined;
  if (base?.status === 'setup-failed') return skipped(planned, `on the base, ${base.reason}`);
  const baseOf = new Map(goals.map((c, index) => [c, base?.results[index]]));
  const claims = planned.cases.map((c, index) => claimCheck(c, head.results[index], baseOf.get(c)));
  return { status: 'ran' as const, claims, notes: planned.notes };
}

function skipped(planned: PlannedCases, reason: string): RuntimeOutcome {
  return { status: 'skipped', reason, claims: [], notes: planned.notes };
}

const caseOf = (planned: PlannedCase) => planned.case;

function runOptions(ctx: CommandContext): RunOptions {
  const runtime = ctx.config.repo?.verify?.runtime;
  return {
    env: toolEnv(ctx.env, [ctx.cwd]),
    ...(runtime?.setup && { setup: runtime.setup }),
    timeoutSeconds: runtime?.timeoutSeconds ?? defaultCaseTimeoutSeconds,
  };
}

function claimCheck(
  planned: PlannedCase,
  head: CaseResult | undefined,
  base?: CaseResult,
): ClaimCheck {
  const { feature, status, path } = planned;
  const { claim, run } = planned.case;
  return {
    feature,
    status,
    claim,
    run,
    path,
    head: head ?? { status: 'fail', reason: 'did not run' },
    ...(base && { base }),
  };
}
