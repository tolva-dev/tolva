import type { ToolSource } from '@tolva/core';
import type { CommandContext } from '../cli/command.ts';
import { gitTree } from '../git/tree.ts';
import { fileToolCache, toolCacheDir } from './cache.ts';
import { toolEnv } from './env.ts';
import { localTools } from './source.ts';

/**
 * The tools of a measurement at `root`: its working tree, or `revision` when given. Fetching a
 * pinned package is the owner's choice (`tools.fetch` in the owner config), never the repository's.
 */
export function toolsAt(context: CommandContext, root: string, revision?: string): ToolSource {
  return localTools({
    tree: gitTree(root, revision),
    cache: fileToolCache(toolCacheDir(context.env, context.home)),
    env: toolEnv(context.env, [context.cwd, root]),
    fetch: fetchAllowed(context),
  });
}

export function fetchAllowed(context: CommandContext): boolean {
  return context.config.owner?.tools?.fetch === true;
}
