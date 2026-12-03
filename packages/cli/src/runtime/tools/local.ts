import type { ToolSource } from '@tolva/core';
import type { CommandContext } from '../cli/command.ts';
import { gitTree } from '../git/tree.ts';
import { fileToolCache, toolCacheDir } from './cache.ts';
import { toolEnv } from './env.ts';
import { installedPackages } from './packages.ts';
import { localTools } from './source.ts';

/**
 * The tool source every measuring command uses: the tools of `root`'s working tree, or of
 * `revision` when given, so measuring a commit hits the cache of any earlier run on its tree.
 */
export function toolSource(context: CommandContext, root: string, revision?: string): ToolSource {
  return context.system.tools(context, root, revision);
}

/**
 * Local tools at `root` (the machine's `System.tools`). Fetching a pinned package is the owner's
 * choice (`tools.fetch` in the owner config), never the repository's.
 */
export function toolsAt(context: CommandContext, root: string, revision?: string): ToolSource {
  return localTools({
    tree: gitTree(root, revision),
    cache: fileToolCache(toolCacheDir(context.env, context.home)),
    env: toolEnv(context.env, [context.cwd, root]),
    fetch: fetchAllowed(context),
    packages: installedPackages(),
  });
}

/** In CI (`--ci`) tools come from the PATH only, unless the owner config sets `tools.fetchInCi`. */
export function fetchAllowed(context: Pick<CommandContext, 'config' | 'values'>): boolean {
  const tools = context.config.owner?.tools;
  return context.values.ci === true ? tools?.fetchInCi === true : tools?.fetch === true;
}
