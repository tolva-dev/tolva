import type { DifferentialOutcome, RuntimeOutcome, SmokeOutcome } from '@tolva/core';
import type { PlannedCases } from './cases.ts';
import type { PlannedDifferentials } from './differential-plan.ts';
import type { BothRuns } from './runs.ts';

export type Runs = BothRuns | { status: 'skipped'; reason: string };

export function claimOutcome(runs: Runs, planned: PlannedCases): RuntimeOutcome {
  const { notes } = planned;
  const skipped = (reason: string) => ({ status: 'skipped' as const, reason, claims: [], notes });
  if (planned.cases.length === 0) return skipped('no claim case names a claim of its feature');
  return runs.status === 'ran'
    ? { status: 'ran', claims: runs.claims, notes }
    : skipped(runs.reason);
}

export function smokeOutcome(runs: Runs): SmokeOutcome {
  if (runs.status === 'ran') return { status: 'ran', checks: runs.smoke };
  return { status: 'skipped', reason: runs.reason, checks: [] };
}

export function differentialOutcome(
  runs: Runs,
  planned: PlannedDifferentials,
): DifferentialOutcome {
  const { notes } = planned;
  const skipped = (reason: string) => ({ status: 'skipped' as const, reason, results: [], notes });
  if (planned.runs.length === 0) return skipped('no differential check has an input to run on');
  return runs.status === 'ran'
    ? { status: 'ran', results: runs.differential, notes }
    : skipped(runs.reason);
}
