import type { Origin } from '../flow/change.ts';
import { gainCounts } from '../judgment/gains.ts';
import type { TradeoffDelta, TradeoffOutcome } from '../judgment/tradeoff.ts';
import type { Judged } from '../judgment/verdicts.ts';
import type { EventPayload } from './event-payloads.ts';
import type { EventDraft } from './run-event.ts';

export interface JudgmentScope {
  repo: string;
  pull: number;
  head: string;
  /** The status the verdict is posted as: `tolva/verify` or `tolva/review`. */
  status: string;
  /** Who sent the pull request, so trust rates can group its verdict and overrides. */
  origin?: Origin;
}

type VerdictValue = EventPayload<'verdict'>['verdict'];

/** One `finding` event per judged finding, then the `verdict` that lists their fingerprints. */
export function judgmentEvents(
  scope: JudgmentScope,
  verdict: VerdictValue,
  findings: readonly Judged[],
): EventDraft[] {
  const base = {
    repo: scope.repo,
    subject: { kind: 'pull' as const, number: scope.pull },
    version: scope.head,
  };
  const { status, origin } = scope;
  return [
    ...findings.map((finding) => ({
      ...base,
      kind: 'finding' as const,
      payload: { status, finding },
    })),
    {
      ...base,
      kind: 'verdict',
      payload: { status, ...(origin && { origin }), verdict, findings: byEffect(findings) },
    },
  ];
}

function byEffect(findings: readonly Judged[]): EventPayload<'verdict'>['findings'] {
  const groups = Object.groupBy(findings, (finding) => finding.effect);
  return Object.fromEntries(
    Object.entries(groups).map(([effect, group]) => [
      effect,
      (group ?? []).map((finding) => finding.fingerprint),
    ]),
  );
}

/** The `tradeoff/result` of a head, recorded beside its verdict. */
export function tradeoffEvent(scope: JudgmentScope, tradeoff: TradeoffOutcome): EventDraft {
  const { net, band, sizing, change, offsets, requirements, lowered, decision, intent } = tradeoff;
  const deltas = tradeoff.deltas.map(deltaPayload);
  return {
    repo: scope.repo,
    subject: { kind: 'pull', number: scope.pull },
    version: scope.head,
    kind: 'tradeoff/result',
    payload: {
      ...{ status: scope.status, net, class: tradeoff.class, band, deltas, change, offsets },
      ...(sizing && { sizing }),
      ...(tradeoff.gains?.status === 'measured' && { gains: gainCounts(tradeoff.gains) }),
      ...{ requirements, lowered },
      ...(decision && { decision: decision.findings }),
      ...(intent && { intent }),
    },
  };
}

function deltaPayload(delta: TradeoffDelta) {
  const { id, aspect, unit, base, head, delta: moved, scale, weight, score } = delta;
  return {
    ...{ id, aspect, unit, base, head, delta: moved, scale, weight, score },
    ...(delta.informational && { informational: delta.informational }),
    ...(delta.kind && { kind: delta.kind }),
    ...(delta.relative && { relative: delta.relative }),
    ...(delta.parts && { parts: delta.parts }),
  };
}
