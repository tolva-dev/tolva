import type { DifferentialResult, RuntimeSide, SmokeResult } from '@tolva/core';
import { inWorktree, type RunOptions } from './run.ts';
import type { Declared } from './runs.ts';

export interface SetupFailure {
  status: 'setup-failed';
  side: RuntimeSide;
  reason: string;
  declared: Declared;
  /** The head's setup failed where the base's passed: the change broke it. */
  onlyHead: boolean;
}

/** A setup failing on `side`, keeping `declared` from running. */
export function failed(side: RuntimeSide, reason: string, declared: Declared): SetupFailure {
  return {
    status: 'setup-failed',
    side,
    reason: `on the ${side}, ${reason}`,
    declared,
    onlyHead: false,
  };
}

/**
 * A setup failing on the head: when smoke or differential checks were to run, the base's setup
 * runs too, and passing there makes the failure the change's, reported rather than skipped.
 */
export async function headFailed(
  root: string,
  base: string,
  reason: string,
  declared: Declared,
  options: RunOptions,
): Promise<SetupFailure> {
  if (declared.smoke.length === 0 && declared.differential.length === 0)
    return failed('head', reason, declared);
  const onBase = await inWorktree(root, base, options, async () => undefined);
  if (onBase.status !== 'ran') return failed('head', reason, declared);
  return {
    ...failed('head', reason, declared),
    reason: `on the head only, ${reason}`,
    onlyHead: true,
  };
}

/** Each smoke check failing on the head with the setup's reason. */
export function headOnlySmoke(failure: SetupFailure): SmokeResult[] {
  const head = { status: 'fail' as const, reason: failure.reason };
  return failure.declared.smoke.map((check) => ({ name: check.name, run: check.run, head }));
}

/** Each differential run changed by the head's setup failing. */
export function headOnlyDifferential(failure: SetupFailure): DifferentialResult[] {
  return failure.declared.differential.map(({ check, input }) => ({
    name: check.name,
    run: check.run,
    ...(input && { input }),
    status: 'changed',
    summary: failure.reason,
    diff: [],
  }));
}
