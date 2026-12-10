import { columns } from '../columns.ts';
import type { UsageDimension, UsageRow, UsageTotals } from '@tolva/core';
import type { UsageView } from './index.ts';
import { tokens, usd } from './format.ts';
import { windowLines } from './windows.ts';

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

/**
 * The totals, metered (in USD) and subscription (calls and tokens) apart when both ran, the cost
 * per merged improvement of the metered calls, the subscription windows, then one table per dimension.
 */
export function renderUsage(view: UsageView): string {
  if (view.totals.calls === 0) return `No agent calls recorded since ${view.since}.`;
  const priced = view.billing.metered.calls > 0;
  const sections = (Object.keys(titles) as UsageDimension[]).flatMap((dimension) => [
    '',
    titles[dimension],
    ...tableOf(rowsOf(view.groups[dimension], dimension), priced),
  ]);
  const improvement = priced ? [improvementText(view)] : [];
  const windows = windowLines(view.rateLimits);
  return [
    `Since ${view.since}`,
    ...billingLines(view),
    ...improvement,
    ...windows,
    ...sections,
  ].join('\n');
}

function billingLines({ totals, billing }: UsageView): string[] {
  if (billing.subscription.calls === 0) return [totalsText(totals, true)];
  if (billing.metered.calls === 0) return [`${totalsText(totals, false)} on subscriptions`];
  return [
    totalsText(totals, false),
    `  metered: ${totalsText(billing.metered, true)}`,
    `  subscription: ${totalsText(billing.subscription, false)}`,
  ];
}

function totalsText(totals: UsageTotals, priced: boolean): string {
  const cached = totals.cacheReadTokens > 0 ? ` (${tokens(totals.cacheReadTokens)} cached)` : '';
  const cost = priced ? `, ${usd(totals.costUsd)}` : '';
  return `${totals.calls} calls, ${tokens(totals.inputTokens)} in${cached}, ${tokens(totals.outputTokens)} out${cost}`;
}

function improvementText({ improvements }: UsageView): string {
  const { merged, costUsd, perMerged } = improvements;
  const each = perMerged === null ? '-' : usd(perMerged);
  return `Per merged improvement: ${each} (${merged} merged, Improve spent ${usd(costUsd)} metered)`;
}

function rowsOf(rows: readonly UsageRow[], dimension: UsageDimension): readonly UsageRow[] {
  return dimension === 'day' ? rows.slice(-shown) : rows.slice(0, shown);
}

function tableOf(rows: readonly UsageRow[], priced: boolean): string[] {
  const cost = (text: string) => (priced ? [text] : []);
  return columns([
    ['', 'calls', 'in', 'cached', 'out', ...cost('cost')],
    ...rows.map((row) => [
      row.key,
      String(row.calls),
      ...[row.inputTokens, row.cacheReadTokens, row.outputTokens].map(tokens),
      ...cost(usd(row.costUsd)),
    ]),
  ]);
}
