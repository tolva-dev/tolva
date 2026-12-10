import type { SubscriptionRow } from '@tolva/core';
import { tokens } from './format.ts';

/** One subscription window as a line: utilization against its ceiling, reset, and tolva's share. */
export function windowText(row: SubscriptionRow): string {
  const plan = row.plan === undefined ? row.agent : `${row.agent} ${row.plan}`;
  const ceiling = row.ceiling === null ? '' : ` of ${row.ceiling}% ceiling`;
  const state = row.current
    ? `${row.usedPercent}%${ceiling}`
    : `reset since (was ${row.usedPercent}%)`;
  const resets = row.resetsAt === undefined ? '' : `, resets ${row.resetsAt}`;
  return `${plan} ${row.name} ${state}${resets}; tolva ${shareText(row.tolva)}`;
}

function shareText({ calls, inputTokens, outputTokens, risePercent }: SubscriptionRow['tolva']) {
  const used = `${calls} calls, ${tokens(inputTokens)} in, ${tokens(outputTokens)} out`;
  return risePercent > 0 ? `${used}, +${risePercent} pts while it ran` : used;
}

export function windowLines(rows: readonly SubscriptionRow[]): string[] {
  return rows.length === 0
    ? []
    : ['Subscription windows:', ...rows.map((row) => `  ${windowText(row)}`)];
}
