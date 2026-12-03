import type { DifferentialResult } from '../judgment/differential-findings.ts';
import type { ClaimCheck } from '../judgment/runtime-findings.ts';
import type { SmokeResult } from '../judgment/smoke-findings.ts';
import type { CaseResult } from '../model/claim-cases.ts';
import {
  differentialErrorEvents,
  differentialEvents,
  type DifferentialRun,
} from './differential-events.ts';
import type { EventPayload } from './event-payloads.ts';
import type { MeasurementScope } from './quality-events.ts';
import type { EventDraft } from './run-event.ts';
import type { RuntimeSide } from './runtime-payloads.ts';

/**
 * What claim cases and smoke checks did on a revision, and on its base where they ran there, and
 * what differential checks found comparing the two.
 */
export interface RuntimeResults {
  claims: readonly ClaimCheck[];
  smoke: readonly SmokeResult[];
  differential: readonly DifferentialResult[];
  /** The side whose setup failed, and what was to run there. */
  errored?: RuntimeError;
}

export interface RuntimeError {
  side: RuntimeSide;
  reason: string;
  claims: readonly { feature: string; claim: string }[];
  smoke: readonly string[];
  differential: readonly DifferentialRun[];
}

type Outcome = Pick<EventPayload<'claim/result'>, 'result' | 'reason'>;

/**
 * One `claim/result` per feature claim and side, one `smoke/result` per check and side, one
 * `differential/result` per check and input.
 */
export function runtimeResultEvents(
  scope: MeasurementScope,
  results: RuntimeResults,
): EventDraft[] {
  return [
    ...claimEvents(scope, results.claims),
    ...results.smoke.flatMap((check) => smokeEvents(scope, check)),
    ...differentialEvents(scope, results.differential),
    ...(results.errored ? errorEvents(scope, results.errored) : []),
  ];
}

function claimEvents(scope: MeasurementScope, claims: readonly ClaimCheck[]): EventDraft[] {
  const groups = Map.groupBy(claims, (check) => `${check.feature}\0${check.claim}`);
  return [...groups.values()].flatMap((group) =>
    sidesOf(group).map((side) => {
      const { feature, claim } = group[0] as ClaimCheck;
      const results = group.flatMap((check) => check[side] ?? []);
      const payload = { feature, claim, side, ...outcomeOf(results), ...recordingsOf(results) };
      return { ...scope, kind: 'claim/result' as const, payload };
    }),
  );
}

function smokeEvents(scope: MeasurementScope, check: SmokeResult): EventDraft[] {
  return sidesOf([check]).map((side) => ({
    ...scope,
    kind: 'smoke/result' as const,
    payload: {
      name: check.name,
      side,
      ...outcomeOf(listed(check[side])),
      ...recordingsOf(listed(check[side])),
    },
  }));
}

function errorEvents(scope: MeasurementScope, errored: RuntimeError): EventDraft[] {
  const outcome = { side: errored.side, result: 'error' as const, reason: errored.reason };
  return [
    ...errored.claims.map(({ feature, claim }) => ({
      ...scope,
      kind: 'claim/result' as const,
      payload: { feature, claim, ...outcome },
    })),
    ...errored.smoke.map((name) => ({
      ...scope,
      kind: 'smoke/result' as const,
      payload: { name, ...outcome },
    })),
    ...differentialErrorEvents(scope, errored.differential, errored.reason),
  ];
}

function sidesOf(checks: readonly { base?: CaseResult }[]): RuntimeSide[] {
  return checks.some((check) => check.base) ? ['head', 'base'] : ['head'];
}

function listed(result: CaseResult | undefined): CaseResult[] {
  return result ? [result] : [];
}

function recordingsOf(results: readonly CaseResult[]): { recordings?: string[] } {
  const recordings = results.flatMap((result) => result.recording ?? []);
  return recordings.length > 0 ? { recordings } : {};
}

/** `fail` when any case failed, else `error` when any could not be judged, else `pass`. */
function outcomeOf(results: readonly CaseResult[]): Outcome {
  const worst =
    results.find((result) => result.status === 'fail') ??
    results.find((result) => result.status === 'error');
  if (!worst) return { result: 'pass' };
  return { result: worst.status, ...(worst.reason !== undefined && { reason: worst.reason }) };
}
