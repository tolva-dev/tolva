import {
  mergedTradeoffs,
  repositoryTradeoff,
  type HistoryEntry,
  type MergedTradeoff,
  type Module,
  type RepositoryTradeoff,
  type RunEvent,
} from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { loadPurpose } from '../../../runtime/config/purpose.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { readHistory } from '../../../runtime/history/history-store.ts';
import { openDefaultRunLog, type RunLogOpener } from '../../../runtime/history/run-log.ts';
import { resolveModules } from '../../../runtime/plugins.ts';
import { renderTradeoff } from './render.ts';
import { locateSource, type SourceLocator, type TradeoffSource } from './source.ts';

export interface TradeoffView extends RepositoryTradeoff {
  /** The repository the merges were read for; null outside a repository with a known forge. */
  repo: string | null;
  merges: MergedTradeoff[];
}

export interface TradeoffDeps {
  modules?: Module[];
  history?: (root: string) => Promise<HistoryEntry[]>;
  openLog?: RunLogOpener;
  locate?: SourceLocator;
}

export function tradeoffCommand(deps: TradeoffDeps = {}): Command<TradeoffView> {
  return {
    name: 'quality:tradeoff',
    aliases: [],
    scope: 'read',
    summary: 'Per-aspect scores over recorded commits, the net trend, and who pays for whom',
    options: { repo: { type: 'string' }, window: { type: 'string' }, merges: { type: 'string' } },
    run: async (ctx) => {
      const repo = typeof ctx.values.repo === 'string' ? ctx.values.repo : undefined;
      const source = await (deps.locate ?? locateSource)(ctx, repo);
      const tradeoff = await aspectTradeoff(source, deps, countOf(ctx.values.window, 'window'));
      const merges = mergedTradeoffs(
        mergeEvents(ctx, deps, source.repo),
        countOf(ctx.values.merges, 'merges'),
      );
      const result = { repo: source.repo, ...tradeoff, merges };
      return { result, effects: [], exitCode: exitCodes.ok };
    },
    render: renderTradeoff,
  };
}

/** The repository's trade-off over its recorded history, weighted by its purpose. */
export async function aspectTradeoff(
  { root, ctx }: Pick<TradeoffSource, 'root' | 'ctx'>,
  deps: Pick<TradeoffDeps, 'modules' | 'history'>,
  window?: number,
): Promise<RepositoryTradeoff> {
  const purpose = await loadPurpose(nodeFileSystem(root));
  return repositoryTradeoff({
    entries: await (deps.history ?? readHistory)(root),
    modules: await resolveModules(ctx, deps.modules ?? builtinModules),
    weights: purpose?.weights ?? {},
    policy: ctx.config.repo?.verify?.tradeoff ?? {},
    window,
  });
}

/** The repository's merges and trade-off results from the run log; none without a slug. */
function mergeEvents(ctx: CommandContext, deps: TradeoffDeps, repo: string | null): RunEvent[] {
  if (repo === null) return [];
  const log = (deps.openLog ?? openDefaultRunLog)(ctx.env, ctx.home);
  try {
    return [
      ...log.query({ repo, kind: 'pull/outcome', limit: 1_000 }),
      ...log.query({ repo, kind: 'tradeoff/result', limit: 5_000 }),
    ];
  } finally {
    log.close();
  }
}

function countOf(value: unknown, name: string): number | undefined {
  if (value === undefined) return undefined;
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1)
    throw new CliError(`--${name} must be a positive whole number`);
  return count;
}
