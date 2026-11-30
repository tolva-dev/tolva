import type { CheckReport } from '../signals/check.ts';
import type { DiffIndicatorReport } from '../signals/diff.ts';
import { fingerprint } from '../signals/fingerprint.ts';
import type { IndicatorReport } from '../signals/report.ts';
import type { Signal } from '../signals/signal.ts';
import type { EventPayload } from './event-payloads.ts';
import type { EventDraft } from './run-event.ts';
import type { Subject } from './subjects.ts';

/** Where a measurement is recorded: a commit of the repository, or a pull request head. */
export interface MeasurementScope {
  repo: string;
  subject: Subject;
  version: string | null;
}

type Snapshot = EventPayload<'signal/snapshot'>;
type FullSnapshot = Snapshot & { signals: NonNullable<Snapshot['signals']> };

/** The `signal/snapshot` of a report; the full set only when the digest differs from `previous`. */
export function snapshotEvent(
  scope: MeasurementScope,
  report: CheckReport,
  previous: string | undefined,
): EventDraft {
  const payload = snapshotOf(indicatorsOf(report).flatMap((indicator) => indicator.signals));
  const { signals, ...counts } = payload;
  const kept = payload.digest === previous ? counts : { ...counts, signals };
  return { ...scope, kind: 'signal/snapshot', payload: kept };
}

/** One `indicator/value` per indicator, with the base's value and status when it is a diff. */
export function indicatorEvents(scope: MeasurementScope, report: CheckReport): EventDraft[] {
  return indicatorsOf(report).map((indicator) => ({
    ...scope,
    kind: 'indicator/value',
    payload: indicatorPayload(indicator),
  }));
}

/** A digest of the signal fingerprints, independent of their order, and the count per rule. */
export function snapshotOf(signals: readonly Signal[]): FullSnapshot {
  const sorted = signals
    .map(({ rule, fingerprint: fp, severity }) => ({ rule, fingerprint: fp, severity }))
    .toSorted((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1));
  const counts = Object.fromEntries(
    Object.entries(Object.groupBy(sorted, (signal) => signal.rule)).map(([rule, group]) => [
      rule,
      group?.length ?? 0,
    ]),
  );
  const digest = fingerprint('signal/snapshot', ...sorted.map(keyOf));
  return { digest, counts, signals: sorted };
}

function keyOf({ rule, fingerprint: fp }: { rule: string; fingerprint: string }): string {
  return `${rule}:${fp}`;
}

function indicatorPayload(
  indicator: IndicatorReport | DiffIndicatorReport,
): EventPayload<'indicator/value'> {
  const { id, value, status } = indicator;
  if (!('baseStatus' in indicator)) return { indicator: id, value, status, baseStatus: null };
  return { indicator: id, value, status, base: indicator.base, baseStatus: indicator.baseStatus };
}

function indicatorsOf(report: CheckReport): (IndicatorReport | DiffIndicatorReport)[] {
  return report.aspects.flatMap((aspect) => aspect.indicators);
}
