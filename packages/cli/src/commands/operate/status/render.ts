import { workSubjectText } from '@tolva/core';
import type { ForgeQuota } from '@tolva/forge';
import type { StatusItem } from '@tolva/runtime/daemon/status-file.ts';
import { storageLines } from '@tolva/runtime/storage/render.ts';
import { windowText } from '../usage/windows.ts';
import type { BudgetRow } from './budgets.ts';
import type { StatusView } from './index.ts';
import { waitingLines } from '../waiting/render.ts';

/** The daemon's state, then what runs, is stuck, waits, and is held back, then quotas, subscription windows, budgets, disk, and the pull requests waiting for a person. */
export function renderStatus(view: StatusView): string {
  const { daemon, budgets, subscription, storage, waiting } = view;
  const lines = daemon
    ? [
        `Daemon ${daemon.pid} ${daemon.alive ? daemon.state : 'not running'} since ${daemon.startedAt}, heartbeat ${daemon.heartbeatAt}`,
        `Loops ${daemon.loops.join(', ')}; ${daemon.passes} pass(es), last ${daemon.lastPassAt ?? 'none'}; ${daemon.errors} error(s)`,
        supervisorText(daemon),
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
  const windows = section('Subscription windows', subscription.map(windowText));
  const money = section('Budgets (USD of metered calls)', budgets.map(budgetText));
  return [...lines, ...windows, ...money, ...disk, ...waitingLines(waiting)].join('\n');
}

function supervisorText({ supervisor, updating }: NonNullable<StatusView['daemon']>): string {
  const by = supervisor ? `Supervised by ${supervisor}` : 'No supervisor restarts it';
  return updating ? `${by}; draining to update to ${updating}` : by;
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
