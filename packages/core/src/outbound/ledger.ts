import type { CheckReport } from '../signals/check.ts';
import type { Signal } from '../signals/signal.ts';

/** One rule whose current signals tolva can only report, never fix. */
export interface RuleLedger {
  rule: string;
  module: string;
  signals: Signal[];
}

/** Rules whose signals are all `fixable: none`, each with its signals, ordered by rule id. */
export function reportOnlyRules(report: CheckReport): RuleLedger[] {
  return [...groupByRule(signalsOf(report))]
    .filter(([, signals]) => signals.every(isReportOnly))
    .map(([rule, signals]) => ({ rule, module: signals[0]?.module ?? '', signals }))
    .sort((a, b) => a.rule.localeCompare(b.rule));
}

const isReportOnly = (signal: Signal) => signal.fixable === 'none';

function signalsOf(report: CheckReport): Signal[] {
  return report.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => indicator.signals),
  );
}

function groupByRule(signals: readonly Signal[]): Map<string, Signal[]> {
  return signals.reduce(
    (groups, signal) => groups.set(signal.rule, [...(groups.get(signal.rule) ?? []), signal]),
    new Map<string, Signal[]>(),
  );
}
