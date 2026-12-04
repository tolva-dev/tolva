import type { DiffIndicatorReport, IndicatorStatus } from '@tolva/core';
import { baselineNote } from './baseline.ts';
import type { ReportInput, Section } from './input.ts';
import { more, plural, table } from '../../../../runtime/report/markdown.ts';

const maxRows = 30;
const icons: Record<IndicatorStatus, string> = { ok: '✅', dip: '↘️', near: '⚠️', breach: '❌' };

/** Indicators that moved, base → head against their tolerance; unchanged ones are only counted. */
export function indicatorSection({ outcome, quality, baseline }: ReportInput): Section {
  const all = quality.aspects.flatMap((aspect) => aspect.indicators);
  const moved = all.filter(hasMoved);
  const breaches = outcome.indicators.breaches.length;
  return {
    status: breaches > 0 ? 'fail' : 'pass',
    title: 'Indicators',
    result:
      breaches > 0
        ? plural(breaches, 'breach', 'breaches')
        : `${moved.length} moved, none breached`,
    body: [
      ...(all.length === 0 ? ['No indicators measured.'] : body(all, moved)),
      ...baselineNote(baseline),
    ],
  };
}

function body(all: DiffIndicatorReport[], moved: DiffIndicatorReport[]): string[] {
  const unchanged = all.length - moved.length;
  return [
    ...table(
      ['Indicator', 'Base → head', 'Best', 'Tolerance', 'Status'],
      moved.slice(0, maxRows).map(row),
    ),
    ...more(moved.length - maxRows, 'indicators'),
    ...(unchanged > 0 ? ['', `${plural(unchanged, 'indicator')} unchanged.`] : []),
  ];
}

function row(indicator: DiffIndicatorReport): string[] {
  const { id, base, value, unit, best, tolerance, baseStatus, status } = indicator;
  return [
    `\`${id}\``,
    `${base ?? '—'} → ${value} ${unit}`,
    `${best}`,
    tolerance === null ? 'none' : `${tolerance}`,
    `${icons[status]} ${baseStatus ?? 'unmeasured'} → ${status}`,
  ];
}

function hasMoved(indicator: DiffIndicatorReport): boolean {
  return indicator.base !== indicator.value || indicator.baseStatus !== indicator.status;
}
