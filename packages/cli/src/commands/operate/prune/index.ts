import type { EventDraft } from '@tolva/core';
import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import { eventRecorder } from '../../../runtime/history/events.ts';
import { openDefaultRunLog, type RunLogOpener } from '../../../runtime/history/run-log.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { pinnedTools } from '../../../runtime/storage/pinned.ts';
import { prunedEvent, pruneStorage, type StorePruned } from '../../../runtime/storage/prune.ts';
import { renderPrune } from './render.ts';

export interface PruneView {
  dryRun: boolean;
  stores: StorePruned[];
}

export interface PruneDependencies {
  openLog: RunLogOpener;
  now(): number;
  alive?(pid: number): boolean;
}

const defaults: PruneDependencies = { openLog: openDefaultRunLog, now: Date.now };

/**
 * `operate:prune`: keeps every store to the owner's `storage` budgets now, as each daemon sweep
 * does; with `--dry-run` it lists what would go. What it removed is recorded as `storage/pruned`.
 */
export function pruneCommand(dependencies: PruneDependencies = defaults): Command<PruneView> {
  return {
    name: 'operate:prune',
    aliases: [],
    scope: 'worktree',
    summary: 'Remove expired caches, recordings, unlisted clones, and stale temp directories',
    options: {},
    run: async (ctx) => {
      const { alive } = dependencies;
      const stores = await pruneStorage({
        ...{ env: ctx.env, home: ctx.home, owner: ctx.config.owner },
        ...{ now: dependencies.now(), dryRun: ctx.dryRun, pinned: pinnedTools(builtinModules) },
        ...(alive && { alive }),
      });
      const event = ctx.dryRun ? undefined : prunedEvent(stores, 'command');
      if (event) record(dependencies.openLog, ctx.env, ctx.home, event);
      return { result: { dryRun: ctx.dryRun, stores }, effects: [], exitCode: exitCodes.ok };
    },
    render: renderPrune,
  };
}

function record(
  openLog: RunLogOpener,
  env: Record<string, string | undefined>,
  home: string,
  event: EventDraft,
): void {
  const log = openLog(env, home);
  try {
    eventRecorder((each) => log.append(each)).record(event);
  } finally {
    log.close();
  }
}
