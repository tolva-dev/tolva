import type { ClaimCheck } from '../judgment/runtime-findings.ts';
import type { SmokeResult } from '../judgment/smoke-findings.ts';
import type { CaseResult } from '../model/claim-cases.ts';
import type { EventPayload } from './event-payloads.ts';
import type { MeasurementScope } from './quality-events.ts';
import type { EventDraft } from './run-event.ts';
import type { RuntimeSide } from './runtime-payloads.ts';

/** What claim cases and smoke checks did on a revision, and on its base where they ran there. */
export interface RuntimeResults {
  claims: readonly ClaimCheck[];
  smoke: readonly SmokeResult[];
  /** The side whose setup failed, and what was to run there. */
  errored?: RuntimeError;
}

export interface RuntimeError {
  side: RuntimeSide;
  reason: string;
  claims: readonly { feature: string; claim: string }[];
  smoke: readonly string[];
}

type Outcome = Pick<EventPayload<'claim/result'>, 'result' | 'reason'>;

/** One `claim/result` per feature claim and side, one `smoke/result` per check and side. */
export function runtimeResultEvents(
  scope: MeasurementScope,
  results: RuntimeResults,
): EventDraft[] {
  return [
    ...claimEvents(scope, results.claims),
    ...results.smoke.flatMap((check) => smokeEvents(scope, check)),
    ...(results.errored ? errorEvents(scope, results.errored) : []),
  ];
}

function claimEvents(scope: MeasurementScope, claims: readonly ClaimCheck[]): EventDraft[] {
  const groups = Map.groupBy(claims, (check) => `${check.feature}\0${check.claim}`);
  return [...groups.values()].flatMap((group) =>
    sidesOf(group).map((side) => {
      const { feature, claim } = group[0] as ClaimCheck;
      const outcome = outcomeOf(group.flatMap((check) => check[side] ?? []));
      const payload = { feature, claim, side, ...outcome };
      return { ...scope, kind: 'claim/result' as const, payload };
    }),
  );
}

function smokeEvents(scope: MeasurementScope, check: SmokeResult): EventDraft[] {
  return sidesOf([check]).map((side) => ({
    ...scope,
    kind: 'smoke/result' as const,
    payload: { name: check.name, side, ...outcomeOf(check[side] ? [check[side]] : []) },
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
  ];
}

function sidesOf(checks: readonly { base?: CaseResult }[]): RuntimeSide[] {
  return checks.some((check) => check.base) ? ['head', 'base'] : ['head'];
}

function outcomeOf(results: readonly CaseResult[]): Outcome {
  const failed = results.find((result) => result.status === 'fail');
  if (!failed) return { result: 'pass' };
  return { result: 'fail', ...(failed.reason !== undefined && { reason: failed.reason }) };
}
