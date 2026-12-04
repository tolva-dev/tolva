import { existsSync } from 'node:fs';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { openRunLog, runLogPath } from '../../../runtime/history/run-log.ts';
import { lastPruneText, usageText } from '../../../runtime/storage/render.ts';
import { overLimit, storageReport, type StorageReport } from '../../../runtime/storage/usage.ts';
import type { Check } from './index.ts';

/** Disk use per store, a warning for each over its limit, and what the last prune removed. */
export async function checkStorage(context: CommandContext): Promise<Check[]> {
  const report = await readReport(context);
  const summary = [...report.stores.map(usageText), lastPruneText(report.lastPrune)].join('; ');
  const over = report.stores.filter(overLimit).map((usage) => ({
    id: 'storage',
    status: 'warning' as const,
    detail: `${usageText(usage)} in ${usage.path}`,
    fix: 'Run tolva operate:prune, or raise the limit under storage: in the owner config',
  }));
  return [{ id: 'storage', status: 'ok', detail: summary }, ...over];
}

/** Reads the run log only when one exists, so doctor never creates it. */
async function readReport(context: CommandContext): Promise<StorageReport> {
  const sources = { env: context.env, home: context.home, owner: context.config.owner };
  const path = runLogPath(context.env, context.home);
  if (!existsSync(path)) return storageReport(sources);
  const log = openRunLog(path);
  try {
    return await storageReport({ ...sources, read: log.query });
  } finally {
    log.close();
  }
}
