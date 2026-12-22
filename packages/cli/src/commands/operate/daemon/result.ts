import { workSubjectText, type DaemonExit } from '@tolva/core';
import type { RunningItem } from '@tolva/runtime/daemon/status-file.ts';
import type { Drained } from './drain.ts';
import { renderService } from './service/command.ts';
import type { InstalledService } from './service/install.ts';

export interface DaemonResult {
  passes: number;
  /** With `--drain`: the daemon asked to drain, how long it took, and what it left stuck. */
  drained?: Drained;
  /** Items reported stuck that had not settled when the daemon stopped; it exits without them. */
  stuck?: RunningItem[];
  /** With `--self-update`: the update the daemon drained for, and how applying it went. */
  update?: DaemonExit['update'];
  /** With `--install-service`: the unit written, or shown under `--dry-run`. */
  service?: InstalledService;
}

/** The result's `update`: the one a self-update made or tried, when there was one. */
export function updateOf({ update }: DaemonExit): Pick<DaemonResult, 'update'> {
  return update ? { update } : {};
}

export function renderDaemon({ passes, drained, stuck = [], service, update }: DaemonResult) {
  if (service) return renderService(service);
  if (!drained) return `Stopped after ${passes} pass(es)${left(stuck)}${updateText(update)}`;
  if (drained.pid === null) return 'No daemon is running';
  const seconds = Math.round(drained.waitedMs / 1000);
  const how = drained.exited ? 'Drained daemon' : 'Gave up waiting for daemon';
  return `${how} ${drained.pid} after ${seconds}s${left(drained.stuck)}`;
}

function updateText(update: DaemonResult['update']): string {
  if (!update) return '';
  const how = update.outcome === 'applied' ? 'updated' : 'failed to update';
  return `; ${how} ${update.from} to ${update.to}, restarting`;
}

function left(items: RunningItem[]): string {
  return items.length === 0 ? '' : `; stuck: ${items.map(itemText).join(', ')}`;
}

function itemText(item: RunningItem): string {
  return `${item.kind} ${workSubjectText(item.repo, item.subject)}`;
}
