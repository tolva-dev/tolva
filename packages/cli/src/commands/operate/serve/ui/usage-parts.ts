import type { UsageRow, UsageTotals } from '@tolva/core';
import { tokens, usd } from '../../usage/render.ts';
import { escapeXml } from '../charts.ts';
import { noLinks, subjectLink, type ForgeLinks } from './forge-links.ts';
import { raw, type Html } from './html.ts';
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

/** One group per row with its calls, tokens, and cost; a subject links to its page. */
export function usageTable(
  caption: string,
  rows: readonly UsageRow[],
  limit = 10,
  links = noLinks,
): Html {
  return table({
    caption,
    head: [caption, 'Calls', 'Input', 'Cached', 'Output', 'Cost'],
    rows: rows
      .slice(0, limit)
      .map((row) => [
        keyCell(row.key, links),
        row.calls,
        tokens(row.inputTokens),
        tokens(row.cacheReadTokens),
        tokens(row.outputTokens),
        usd(row.costUsd),
      ]),
    none: 'No agent calls.',
  });
}

/** `owner/name pull/12` links to that pull request's page; any other key is text. */
function keyCell(key: string, links: ForgeLinks): Html | string {
  const subject = /^(\S+) (pull|issue)\/(\d+)$/.exec(key);
  if (!subject?.[1] || !subject[2]) return key;
  return subjectLink(links, subject[1], { kind: subject[2], number: Number(subject[3]) }, key);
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
