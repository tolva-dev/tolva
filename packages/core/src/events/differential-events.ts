import type { DifferentialResult } from '../judgment/differential-findings.ts';
import type { MeasurementScope } from './quality-events.ts';
import type { EventDraft } from './run-event.ts';

/** A differential run a failed setup kept from running: its check, and its input if any. */
export interface DifferentialRun {
  name: string;
  input?: string;
}

/** One `differential/result` per check and input: `same` or `changed`, with how. */
export function differentialEvents(
  scope: MeasurementScope,
  results: readonly DifferentialResult[],
): EventDraft[] {
  return results.map((result) => {
    const reason = result.status === 'changed' ? (result.summary ?? 'output differs') : undefined;
    const { recordings } = result;
    return differentialEvent(scope, result, { result: result.status, reason, recordings });
  });
}

/** `error` for each run a failed setup kept from running. */
export function differentialErrorEvents(
  scope: MeasurementScope,
  runs: readonly DifferentialRun[],
  reason: string,
): EventDraft[] {
  return runs.map((run) => differentialEvent(scope, run, { result: 'error', reason }));
}

function differentialEvent(
  scope: MeasurementScope,
  run: DifferentialRun,
  outcome: {
    result: 'same' | 'changed' | 'error';
    reason: string | undefined;
    recordings?: string[] | undefined;
  },
): EventDraft {
  const { result, reason, recordings = [] } = outcome;
  const payload = {
    name: run.name,
    ...(run.input !== undefined && { input: run.input }),
    result,
    ...(reason !== undefined && { reason }),
    ...(recordings.length > 0 && { recordings }),
  };
  return { ...scope, kind: 'differential/result' as const, payload };
}
