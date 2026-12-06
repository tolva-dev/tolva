import { columns } from '../columns.ts';
import type { UsageDimension, UsageRow, UsageTotals } from '@tolva/core';
import type { UsageView } from './index.ts';

const titles: Record<UsageDimension, string> = {
  day: 'By day',
  repo: 'By repository',
  stage: 'By stage',
  recipe: 'By recipe',
  subject: 'Top subjects',
  model: 'By model',
};

/** The rows each section shows as text; `--json` gives every row. */
const shown = 10;

/** The totals, the cost per merged improvement, then one table per dimension. */
export function renderUsage(view: UsageView): string {
  if (view.totals.calls === 0) return `No agent calls recorded since ${view.since}.`;
  const sections = (Object.keys(titles) as UsageDimension[]).flatMap((dimension) => [
    '',
    titles[dimension],
    ...tableOf(rowsOf(view.groups[dimension], dimension)),
  ]);
  return [`Since ${view.since}`, totalsText(view.totals), improvementText(view), ...sections].join(
    '\n',
  );
}

function totalsText(totals: UsageTotals): string {
  const cached = totals.cacheReadTokens > 0 ? ` (${tokens(totals.cacheReadTokens)} cached)` : '';
  return `${totals.calls} calls, ${tokens(totals.inputTokens)} in${cached}, ${tokens(totals.outputTokens)} out, ${usd(totals.costUsd)}`;
}

function improvementText({ improvements }: UsageView): string {
  const { merged, costUsd, perMerged } = improvements;
  const each = perMerged === null ? '-' : usd(perMerged);
  return `Per merged improvement: ${each} (${merged} merged, Improve spent ${usd(costUsd)})`;
}

function rowsOf(rows: readonly UsageRow[], dimension: UsageDimension): readonly UsageRow[] {
  return dimension === 'day' ? rows.slice(-shown) : rows.slice(0, shown);
}

function tableOf(rows: readonly UsageRow[]): string[] {
  return columns([
    ['', 'calls', 'in', 'cached', 'out', 'cost'],
    ...rows.map((row) => [
      row.key,
      String(row.calls),
      ...[row.inputTokens, row.cacheReadTokens, row.outputTokens].map(tokens),
      usd(row.costUsd),
    ]),
  ]);
}

/** Tokens in thousands or millions, as people read them. */
export function tokens(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(count);
}

export function usd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}
