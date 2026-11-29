import type { CheckReport } from './check.ts';
import type { IndicatorStatus } from './indicator.ts';
import type { AspectReport, IndicatorReport } from './report.ts';
import type { Signal } from './signal.ts';

export interface DiffReport extends CheckReport {
  base: string;
  aspects: DiffAspectReport[];
  resolved: Signal[];
}

export interface DiffAspectReport extends Omit<AspectReport, 'indicators'> {
  indicators: DiffIndicatorReport[];
}

export interface DiffIndicatorReport extends Omit<IndicatorReport, 'signals'> {
  base: number | null;
  baseStatus: IndicatorStatus | null;
  signals: DiffSignal[];
}

export type DiffSignal = Signal & { diff: 'new' | 'unchanged' };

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
  const signals = head.signals.map((signal) => ({
    ...signal,
    diff: known.has(signal.fingerprint) ? ('unchanged' as const) : ('new' as const),
  }));
  return { ...head, base: base?.value ?? null, baseStatus: base?.status ?? null, signals };
}

function indicatorsOf(report: CheckReport): IndicatorReport[] {
  return report.aspects.flatMap((aspect) => aspect.indicators);
}

function fingerprintsOf(indicator: IndicatorReport): string[] {
  return indicator.signals.map((signal) => signal.fingerprint);
}
