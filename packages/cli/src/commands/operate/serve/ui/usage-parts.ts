import type { UsageRow, UsageTotals } from '@tolva/core';
import { tokens, usd } from '../../usage/format.ts';
import { barsSvg } from './bars.ts';
import { href, link, type Html } from './html.ts';
import { stats, table } from './parts.ts';

/** Calls, tokens, cache reads, and cost as a row of labelled numbers. */
export function totalsStats(totals: UsageTotals, extra: [string, string][] = []): Html {
  return stats([
    ['Cost', usd(totals.costUsd)],
    ['Calls', totals.calls],
    ['Input tokens', tokens(totals.inputTokens)],
    ['Cached input', tokens(totals.cacheReadTokens)],
    ['Output tokens', tokens(totals.outputTokens)],
    ...extra,
  ]);
}

/** One group per row with its calls, tokens, and metered cost; a subject links to its page. */
export function usageTable(
  caption: string,
  rows: readonly UsageRow[],
  limit = 10,
  priced = true,
): Html {
  const cost = <T>(cell: T) => (priced ? [cell] : []);
  return table({
    caption,
    head: [caption, 'Calls', 'Input', 'Cached', 'Output', ...cost('Cost')],
    rows: rows
      .slice(0, limit)
      .map((row) => [
        keyCell(row.key),
        row.calls,
        tokens(row.inputTokens),
        tokens(row.cacheReadTokens),
        tokens(row.outputTokens),
        ...cost(usd(row.costUsd)),
      ]),
    none: 'No agent calls.',
    titled: true,
  });
}

/** `owner/name pull/12` links to that pull request's page; any other key is text. */
function keyCell(key: string): Html | string {
  const pull = /^(\S+) pull\/(\d+)$/.exec(key);
  return pull ? link(href('/pull', { repo: pull[1], number: pull[2] }), key) : key;
}

/** Cost per day as bars, one per day with calls, labelled for screen readers. */
export function costTrend(days: readonly UsageRow[]): Html {
  const high = Math.max(...days.map((day) => day.costUsd), 0);
  const bars = days.map((day) => ({
    value: day.costUsd,
    title: `${day.key}: ${usd(day.costUsd)}, ${day.calls} calls`,
  }));
  return barsSvg(bars, `Cost per day over ${days.length} days, highest ${usd(high)}`);
}
