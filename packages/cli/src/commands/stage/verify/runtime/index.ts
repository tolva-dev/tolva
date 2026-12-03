import type {
  DifferentialOutcome,
  FileSystem,
  RuntimeResults,
  RuntimeOutcome,
  SelectionChange,
  SmokeOutcome,
} from '@tolva/core';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { gitFileSystem } from '../../../../runtime/git/git-filesystem.ts';
import { recordingsPath } from '../../../../runtime/recordings/location.ts';
import { createRecorder, type RecordingScope } from '../../../../runtime/recordings/recorder.ts';
import { readClaimCases } from './cases.ts';
import { planDifferential, withScratch } from './differential-plan.ts';
import { runOptions, trustReason } from './options.ts';
import { claimOutcome, differentialOutcome, smokeOutcome, type Runs } from './outcomes.ts';
import { runtimeResults } from './results.ts';
import { runOnHeadAndBase, type Declared, type RuntimeRevisions } from './runs.ts';
import type { CaseJudge } from './run.ts';
import { selectMethod, type MethodSelection } from './selection.ts';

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
 * head, and against the base where a change between the two is what counts. Claim cases always run;
 * smoke and differential checks only for the changes they are selected for. `judge` decides the
 * cases whose expectation no exact text states. With a `scope`, each run's output is kept as a
 * recording under it.
 */
export async function verifyRuntime(
  ctx: CommandContext,
  revisions: RuntimeRevisions,
  change: SelectionChange,
  judge?: CaseJudge,
  scope?: RecordingScope,
): Promise<RuntimeVerification> {
  const policy = await gitFileSystem(ctx.cwd, revisions.policy);
  const configured = ctx.config.repo?.verify?.runtime;
  const planned = await readClaimCases(policy);
  const smoke = selectMethod('smoke', change, configured?.smoke);
  const checks = selectMethod('differential', change, configured?.differential);
  const differential = await planDifferential(policy, checks.run);
  const declared = { cases: planned.cases, smoke: smoke.run, differential: differential.runs };
  const runs = await runDeclared(ctx, revisions, declared, policy, { judge, scope });
  const hasClaims = planned.cases.length > 0 || planned.notes.length > 0;
  const outcomes = {
    ...(hasClaims && { runtime: claimOutcome(runs, planned) }),
    ...(smoke.declared.length > 0 && { smoke: smokeOutcome(unselected(smoke) ?? runs) }),
    ...(checks.declared.length > 0 && {
      differential: differentialOutcome(unselected(checks) ?? runs, differential),
    }),
  };
  return { outcomes, ...(runs.status !== 'skipped' && { results: runtimeResults(runs) }) };
}

function unselected(selection: MethodSelection<unknown>): Runs | undefined {
  return selection.skipped ? { status: 'skipped', reason: selection.skipped } : undefined;
}

async function runDeclared(
  ctx: CommandContext,
  revisions: RuntimeRevisions,
  declared: Declared,
  policy: FileSystem,
  { judge, scope }: { judge?: CaseJudge | undefined; scope?: RecordingScope | undefined },
): Promise<Runs> {
  const reason = trustReason(ctx);
  if (reason) return { status: 'skipped', reason };
  const recorder = scope && createRecorder(recordingsPath(ctx.env, ctx.home), scope, ctx.env);
  const options = { ...runOptions(ctx), ...(judge && { judge }), ...(recorder && { recorder }) };
  if (declared.differential.length === 0)
    return runOnHeadAndBase(ctx.cwd, revisions, declared, options);
  return withScratch(policy, declared.differential, (scratch) =>
    runOnHeadAndBase(ctx.cwd, revisions, declared, { ...options, scratch }),
  );
}
