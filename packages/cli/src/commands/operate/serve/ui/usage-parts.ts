import type { UsageRow, UsageTotals } from '@tolva/core';
import { tokens, usd } from '../../usage/format.ts';
import { escapeXml } from '../charts.ts';
import { href, link, raw, type Html } from './html.ts';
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
  });
}

/** `owner/name pull/12` links to that pull request's page; any other key is text. */
function keyCell(key: string): Html | string {
  const pull = /^(\S+) pull\/(\d+)$/.exec(key);
  return pull ? link(href('/pull', { repo: pull[1], number: pull[2] }), key) : key;
}

/** Cost per day as bars, one per day with calls, labelled for screen readers. */
export function costTrend(days: readonly UsageRow[], width = 320, height = 96): Html {
  const high = Math.max(...days.map((day) => day.costUsd), 0);
  const step = days.length === 0 ? width : width / days.length;
  const bars = days.map((day, index) => {
    const tall = high === 0 ? 1 : Math.max(1, (day.costUsd / high) * (height - 4));
    const title = escapeXml(`${day.key}: ${usd(day.costUsd)}, ${day.calls} calls`);
    const x = (index * step + 1).toFixed(1);
    const bar = `x="${x}" y="${(height - tall).toFixed(1)}" width="${Math.max(1, step - 2).toFixed(1)}" height="${tall.toFixed(1)}"`;
    return `<rect ${bar} fill="currentColor"><title>${title}</title></rect>`;
  });
  const label = escapeXml(`Cost per day over ${days.length} days, highest ${usd(high)}`);
  return raw(
    `<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 ${width} ${height}" class="chart"><title>${label}</title>${bars.join('')}</svg>`,
  );
}
