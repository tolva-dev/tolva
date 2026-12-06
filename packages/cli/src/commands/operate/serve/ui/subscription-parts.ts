import type { SubscriptionRow, UsageTotals } from '@tolva/core';
import { tokens } from '../../usage/format.ts';
import { html, time, type Html } from './html.ts';
import { section, stats, table } from './parts.ts';

/** Calls and tokens of subscription calls, which cost nothing per call. */
export function subscriptionStats(totals: UsageTotals): Html {
  return stats([
    ['Calls', totals.calls],
    ['Input tokens', tokens(totals.inputTokens)],
    ['Cached input', tokens(totals.cacheReadTokens)],
    ['Output tokens', tokens(totals.outputTokens)],
  ]);
}

/** Each plan window the agents last reported: utilization against its ceiling, reset, and tolva's share. */
export function windowsSection(rows: readonly SubscriptionRow[]): Html {
  if (rows.length === 0) return html``;
  return section(
    'Subscription windows',
    table({
      caption: 'Subscription windows',
      head: ['Plan', 'Window', 'Used', 'Ceiling', 'Resets', 'tolva calls', 'tolva tokens', 'Rise'],
      rows: rows.map((row) => [
        row.plan === undefined ? row.agent : `${row.agent} ${row.plan}`,
        row.name,
        usedCell(row),
        row.ceiling === null ? '-' : `${row.ceiling}%`,
        time(row.resetsAt),
        row.tolva.calls,
        `${tokens(row.tolva.inputTokens)} in, ${tokens(row.tolva.outputTokens)} out`,
        `${row.tolva.risePercent} pts`,
      ]),
      none: 'No subscription window reported yet.',
    }),
    "Utilization as the agent CLI last reported it; the rise counts other use of the plan between tolva's calls too.",
  );
}

function usedCell(row: SubscriptionRow): Html {
  if (!row.current) return html`reset since (was ${row.usedPercent}%)`;
  const high = row.ceiling ?? 100;
  return html`<meter
      min="0"
      max="100"
      high="${high}"
      value="${row.usedPercent}"
      aria-hidden="true"
    ></meter>
    ${row.usedPercent}%`;
}
