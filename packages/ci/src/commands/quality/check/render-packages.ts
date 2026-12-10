import type { DiffSignal, Signal } from '@tolva/core';
import { indicatorLine, type AnyIndicator, type AnyReport } from './indicator-line.ts';

type AnyPackage = NonNullable<AnyReport['packages']>[number];

const shownIndicators = 5;

/** Per package: its signals, and the indicators that are not ok or moved against the base. */
export function renderPackages(report: AnyReport): string {
  const packages = report.packages ?? [];
  if (packages.length === 0) return '';
  return [`Packages (${packages.length})`, ...packages.flatMap(renderPackage)].join('\n');
}

function renderPackage(pkg: AnyPackage): string[] {
  const aspects: readonly { indicators: readonly AnyIndicator[] }[] = pkg.aspects;
  const indicators = aspects.flatMap((aspect) => aspect.indicators);
  const notable = indicators.filter(isNotable);
  const more = notable.length - shownIndicators;
  return [
    `  ${pkg.name} (${pkg.path}): ${summaryOf(indicators)}`,
    ...notable.slice(0, shownIndicators).map((indicator) => indicatorLine(indicator, '    ')),
    ...(more > 0 ? [`      … ${more} more (use --json)`] : []),
  ];
}

function summaryOf(indicators: AnyIndicator[]): string {
  const signals: (Signal | DiffSignal)[] = indicators.flatMap((indicator) => indicator.signals);
  const fresh = signals.filter((signal) => 'diff' in signal && signal.diff === 'new').length;
  const notOk = indicators.filter((indicator) => indicator.status !== 'ok').length;
  return [
    `${signals.length} signals`,
    ...(fresh > 0 ? [`${fresh} new`] : []),
    `${notOk} of ${indicators.length} indicators not ok`,
  ].join(', ');
}

function isNotable(indicator: AnyIndicator): boolean {
  const moved = 'base' in indicator && indicator.base !== indicator.value;
  return indicator.status !== 'ok' || moved;
}
