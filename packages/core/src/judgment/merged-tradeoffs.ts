import type { EventPayload } from '../events/event-payloads.ts';
import type { RunEvent } from '../events/run-event.ts';
import type { NetClass } from './tradeoff-offsets.ts';
import { round } from './tradeoff-offsets.ts';

/** A merged pull request and the net of the trade-off its last verified head recorded. */
export interface MergedTradeoff {
  pull: number;
  mergedAt: string;
  commit: string | null;
  head: string | null;
  net: number;
  class: NetClass;
  /** The scored deltas summed per aspect. */
  aspects: Record<string, number>;
}

type Tradeoff = Extract<RunEvent, { kind: 'tradeoff/result' }>;
type Outcome = Extract<RunEvent, { kind: 'pull/outcome' }>;

export const defaultMergedShown = 10;

/** The last `limit` merges, newest first, each with its trade-off; a merge without one is left out. */
export function mergedTradeoffs(
  events: readonly RunEvent[],
  limit = defaultMergedShown,
): MergedTradeoff[] {
  const results = events.filter((event): event is Tradeoff => event.kind === 'tradeoff/result');
  return mergesOf(events)
    .flatMap((merge) => {
      const result = latestFor(results, merge.subject.number);
      return result ? [mergedOf(merge, result)] : [];
    })
    .slice(0, limit);
}

function mergesOf(events: readonly RunEvent[]): Outcome[] {
  const merges = events.filter(
    (event): event is Outcome =>
      event.kind === 'pull/outcome' && event.payload.outcome === 'merged',
  );
  return merges
    .toSorted((a, b) => b.payload.at.localeCompare(a.payload.at))
    .filter(
      (merge, index, all) =>
        all.findIndex((m) => m.subject.number === merge.subject.number) === index,
    );
}

function latestFor(results: readonly Tradeoff[], pull: number | undefined): Tradeoff | undefined {
  return results
    .filter((result) => result.subject.number === pull)
    .toSorted((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))[0];
}

function mergedOf(merge: Outcome, result: Tradeoff): MergedTradeoff {
  return {
    ...{ pull: merge.subject.number ?? 0, mergedAt: merge.payload.at },
    ...{ commit: merge.payload.commit ?? null, head: result.version },
    ...{ net: result.payload.net, class: result.payload.class, aspects: perAspect(result.payload) },
  };
}

function perAspect(payload: EventPayload<'tradeoff/result'>): Record<string, number> {
  const sums = payload.deltas.reduce<Record<string, number>>(
    (totals, delta) => ({
      ...totals,
      [delta.aspect]: (totals[delta.aspect] ?? 0) + (delta.score ?? 0),
    }),
    {},
  );
  return Object.fromEntries(Object.entries(sums).map(([aspect, sum]) => [aspect, round(sum)]));
}
