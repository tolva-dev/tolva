import type { Direction } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { revisionPolicy } from '../../../runtime/config/policy.ts';
import { loadRegistry, ownerRegistry } from '../../../runtime/plugins.ts';
import type { Registry } from '../../../runtime/registry.ts';
import { defaultBranchRef, repositoryRoot } from '../repository-root.ts';

export type DirectionOf = (repo: string, indicator: string) => Direction;

/**
 * Each indicator's direction from the rules each repository's registry knows: its default-branch
 * config and plugins when it is checked out here, else the owner's. `down` (a count) otherwise.
 */
export async function directionsOf(
  ctx: CommandContext,
  repos: readonly string[],
): Promise<DirectionOf> {
  const tables = await Promise.all(
    [...new Set(repos)].map(
      async (repo) => [repo, directionTable(await registryOf(ctx, repo))] as const,
    ),
  );
  const byRepo = new Map(tables);
  return (repo, indicator) => byRepo.get(repo)?.get(indicator) ?? 'down';
}

async function registryOf(ctx: CommandContext, repo: string): Promise<Registry> {
  const located = await repositoryRoot(ctx, repo).catch(() => undefined);
  if (!located) return ownerRegistry(ctx);
  const here = { ...ctx, cwd: located.root };
  return revisionPolicy(here, await defaultBranchRef(located.root))
    .then(loadRegistry)
    .catch(() => ownerRegistry(ctx));
}

function directionTable(registry: Registry): Map<string, Direction> {
  const rules = registry.modules.flatMap((module) => module.rules);
  return new Map(rules.map((rule) => [rule.id, rule.metric?.direction ?? 'down'] as const));
}
