import type { CheckReport, DiffReport } from '@tolva/core';

export type AnyReport = CheckReport | DiffReport;
export type AnyIndicator = AnyReport['aspects'][number]['indicators'][number];

/** One indicator's value, base, drawdown, and status on a line. */
export function indicatorLine(indicator: AnyIndicator, indent = '  '): string {
  const tolerance = indicator.tolerance ?? '∞';
  const base = 'base' in indicator ? ` (base ${indicator.base ?? '-'})` : '';
  return [
    `${indent}${indicator.id.padEnd(40)}`,
    `${indicator.value}${base}`.padStart(4),
    `  drawdown ${indicator.drawdown}/${tolerance}`.padEnd(18),
    indicator.status,
  ].join('');
}
