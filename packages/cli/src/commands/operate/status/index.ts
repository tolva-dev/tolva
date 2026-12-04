import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import {
  daemonStatusPath,
  readDaemonStatus,
  type DaemonStatus,
} from '../../../runtime/daemon/status-file.ts';
import { openDefaultRunLog, type RunLogOpener } from '../../../runtime/history/run-log.ts';
import { processAlive } from '../../../runtime/daemon/process.ts';
import {
  storageReport,
  type StorageReport,
  type UsageSources,
} from '../../../runtime/storage/usage.ts';
import { budgetsToday, type BudgetRow } from './budgets.ts';
import { renderStatus } from './render.ts';
import { commandSpecs } from '../../../command-specs.ts';
import { repositorySlug } from '../../../runtime/forge/repositories.ts';

export interface StatusView {
  /** What the daemon last wrote, with whether it still runs; null when none ever ran. */
  daemon: (DaemonStatus & { alive: boolean }) | null;
  /** Today's model spend: the machine first, then each configured repository. */
  budgets: BudgetRow[];
  /** Disk use per store and what the last prune removed. */
  storage: StorageReport;
}

export interface StatusDependencies {
  openLog: RunLogOpener;
  alive(pid: number): boolean;
  now(): Date;
  storage?(sources: UsageSources): Promise<StorageReport>;
}

/** A daemon whose heartbeat is older than this is reported as not alive. */
const staleMs = 3 * 30_000;

const defaults: StatusDependencies = {
  openLog: openDefaultRunLog,
  alive: processAlive,
  now: () => new Date(),
  storage: storageReport,
};

export function daemonStatusCommand(
  dependencies: StatusDependencies = defaults,
): Command<StatusView> {
  return {
    ...commandSpecs['operate:status'],
    run: async (ctx) => {
      const status = await readDaemonStatus(daemonStatusPath(ctx.env, ctx.home));
      const now = dependencies.now();
      const log = dependencies.openLog(ctx.env, ctx.home);
      try {
        const budgets = budgetsToday({
          read: log.query,
          repositories: (ctx.config.owner?.repositories ?? []).map(repositorySlug),
          machine: ctx.config.owner?.scheduler?.budget,
          budget: ctx.config.owner?.agents?.budget,
          now,
        });
        const daemon = status ? { ...status, alive: alive(status, now, dependencies) } : null;
        const sources = { env: ctx.env, home: ctx.home, owner: ctx.config.owner, read: log.query };
        const storage = await (dependencies.storage ?? storageReport)(sources);
        return { result: { daemon, budgets, storage }, effects: [], exitCode: exitCodes.ok };
      } finally {
        log.close();
      }
    },
    render: renderStatus,
  };
}

function alive(status: DaemonStatus, now: Date, dependencies: StatusDependencies): boolean {
  const fresh = now.getTime() - Date.parse(status.heartbeatAt) <= staleMs;
  return status.state !== 'stopped' && fresh && dependencies.alive(status.pid);
}
