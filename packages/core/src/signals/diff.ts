import type { CheckReport } from './check.ts';
import type { IndicatorStatus } from '../model/indicator.ts';
import type { AspectReport, IndicatorReport } from './report.ts';
import { partDeltas, type PartDelta } from './parts.ts';
import type { Signal } from './signal.ts';

export interface DiffReport extends CheckReport {
  base: string;
  aspects: DiffAspectReport[];
  resolved: Signal[];
}

export interface DiffAspectReport extends Omit<AspectReport, 'indicators'> {
  indicators: DiffIndicatorReport[];
}

export interface DiffIndicatorReport extends Omit<IndicatorReport, 'signals' | 'parts'> {
  base: number | null;
  baseStatus: IndicatorStatus | null;
  signals: DiffSignal[];
  /** The parts that changed, such as functions, when both revisions broke the value down. */
  partDeltas?: PartDelta[];
}

/** `unknown` when the base could not measure the indicator, so new and unchanged cannot be told apart. */
export type DiffSignal = Signal & { diff: 'new' | 'unchanged' | 'unknown' };

export function diffReports(base: CheckReport, head: CheckReport, baseRef: string): DiffReport {
  const baseIndicators = new Map(indicatorsOf(base).map((indicator) => [indicator.id, indicator]));
  const headFingerprints = new Set(indicatorsOf(head).flatMap(fingerprintsOf));
  const aspects = head.aspects.map((aspect) => ({
    ...aspect,
    indicators: aspect.indicators.map((indicator) =>
      diffIndicator(indicator, baseIndicators.get(indicator.id)),
    ),
  }));
  const resolved = indicatorsOf(base)
    .flatMap((indicator) => indicator.signals)
    .filter((signal) => !headFingerprints.has(signal.fingerprint));
  return { ...head, base: baseRef, aspects, resolved };
}

export function newSignals(report: DiffReport): DiffSignal[] {
  return report.aspects.flatMap((a) =>
    a.indicators.flatMap((i) => i.signals.filter((s) => s.diff === 'new')),
  );
}

function diffIndicator(
  head: IndicatorReport,
  base: IndicatorReport | undefined,
): DiffIndicatorReport {
  const known = new Set(base ? fingerprintsOf(base) : []);
  const diffOf = (signal: Signal) => {
    if (!base) return 'unknown' as const;
    return known.has(signal.fingerprint) ? ('unchanged' as const) : ('new' as const);
  };
  const signals = head.signals.map((signal) => ({ ...signal, diff: diffOf(signal) }));
  const { parts, ...rest } = head;
  const changed = parts && base?.parts && { partDeltas: partDeltas(base.parts, parts) };
  return {
    ...rest,
    base: base?.value ?? null,
    baseStatus: base?.status ?? null,
    signals,
    ...changed,
  };
}

function indicatorsOf(report: CheckReport): IndicatorReport[] {
  return report.aspects.flatMap((aspect) => aspect.indicators);
}

function fingerprintsOf(indicator: IndicatorReport): string[] {
  return indicator.signals.map((signal) => signal.fingerprint);
}
