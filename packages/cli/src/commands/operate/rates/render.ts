import { columns } from '../columns.ts';
import type { RateRow } from '@tolva/core';
import type { RatesView } from './index.ts';

const header = [
  'repository',
  'origin',
  'rule',
  'opened',
  'merged',
  'closed',
  'reverted',
  'merge',
  'revert',
  'judged',
  'override',
  'asked',
  'accept',
];

/** One line per repository, origin, and rule: counts, then rates as percentages. */
export function renderRates({ since, rows }: RatesView): string {
  if (rows.length === 0) return `Nothing recorded since ${since}.`;
  return [`Since ${since}`, ...columns([header, ...rows.map(cellsOf)])].join('\n');
}

function cellsOf(row: RateRow): string[] {
  return [
    row.repo,
    row.origin,
    row.rule ?? '-',
    ...[row.opened, row.merged, row.closed, row.reverted].map(String),
    percent(row.mergeRate),
    percent(row.revertRate),
    String(row.judged),
    percent(row.overrideRate),
    String(row.asked),
    percent(row.acceptRate),
  ];
}

export function percent(rate: number | null): string {
  return rate === null ? '-' : `${Math.round(rate * 100)}%`;
}
