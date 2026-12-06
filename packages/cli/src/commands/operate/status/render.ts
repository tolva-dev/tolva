import { workSubjectText } from '@tolva/core';
import type { ForgeQuota } from '@tolva/forge';
import type { StatusItem } from '../../../runtime/daemon/status-file.ts';
import { storageLines } from '../../../runtime/storage/render.ts';
import type { BudgetRow } from './budgets.ts';
import type { StatusView } from './index.ts';

/** The daemon's state, then what runs, is stuck, waits, and is held back, then quotas, budgets, and disk. */
export function renderStatus({ daemon, budgets, storage }: StatusView): string {
  const lines = daemon
    ? [
        `Daemon ${daemon.pid} ${daemon.alive ? daemon.state : 'not running'} since ${daemon.startedAt}, heartbeat ${daemon.heartbeatAt}`,
        `Loops ${daemon.loops.join(', ')}; ${daemon.passes} pass(es), last ${daemon.lastPassAt ?? 'none'}; ${daemon.errors} error(s)`,
        ...section(
          'Running',
          daemon.running.map((each) => `${itemText(each)} since ${each.startedAt}`),
        ),
        ...section(
          'Stuck',
          daemon.stuck.map((each) => `${itemText(each)} past ${each.deadlineAt}`),
        ),
        ...section('Queued', daemon.queue.map(itemText)),
        ...section(
          'Limited',
          daemon.limited.map((each) => `${itemText(each)}: ${each.reason}`),
        ),
        ...section('Forge quotas', daemon.quotas.map(quotaText)),
      ]
    : ['No daemon has run on this machine'];
  const disk = section('Disk', storageLines(storage));
  return [...lines, ...section('Budgets', budgets.map(budgetText)), ...disk].join('\n');
}

function section(title: string, rows: string[]): string[] {
  return rows.length === 0 ? [] : [`${title}:`, ...rows.map((row) => `  ${row}`)];
}

function itemText(item: StatusItem): string {
  return `${item.kind} ${workSubjectText(item.repo, item.subject)}`;
}

function quotaText(quota: ForgeQuota): string {
  return `${quota.key} ${quota.remaining}/${quota.limit}, resets ${quota.resetAt}`;
}

function budgetText({ scope, period, spent, limit }: BudgetRow): string {
  const calls = `${spent.calls}${limit.calls === null ? '' : `/${limit.calls}`} calls`;
  const cost = `$${spent.costUsd.toFixed(2)}${limit.costUsd === null ? '' : `/$${limit.costUsd}`}`;
  return `${scope}${period === 'month' ? ' this month' : ''} ${calls}, ${cost}`;
}
