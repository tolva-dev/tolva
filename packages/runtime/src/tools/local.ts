import type { PackageReleaseLookup, ToolSource } from '@tolva/core';
import type { CommandContext } from '../cli/command.ts';
import { gitTree } from '../git/tree.ts';
import { fileToolCache, toolCacheDir } from './cache.ts';
import { toolEnv } from './env.ts';
import { packageReleaseLookup, releaseCacheDir } from './releases.ts';
import { installedPackages } from './packages.ts';
import { localTools } from './source.ts';
import { fileProbeCache, probesDir } from './probes.ts';
import { bundledTools, noBundle, type BundledTools } from '../measure/bundled-tools.ts';
import { bundleOption } from '../measure/option.ts';

/**
 * The tool source every measuring command uses: the tools of `root`'s working tree, or of
 * `revision` when given, so measuring a commit hits the cache of any earlier run on its tree. A
 * measurement bundle of the same tree (`bundled`, else `--bundle`) answers before them.
 */
export function toolSource(
  context: CommandContext,
  root: string,
  revision?: string,
  bundled?: BundledTools,
): ToolSource {
  const tools = context.system.tools(context, root, revision);
  if (bundled === noBundle) return tools;
  const option = bundled ? undefined : bundleOption(context);
  const given = bundled ?? (option && { bundle: option, trusted: true });
  return given ? bundledTools(tools, given, gitTree(root, revision)) : tools;
}

/**
 * Local tools at `root` (the machine's `System.tools`). Fetching a pinned package is the owner's
 * choice (`tools.fetch` in the owner config), never the repository's. Registry release dates are
 * metadata only: they are looked up through their own cache whatever `tools.fetch` says, unless
 * the owner sets `tools.registryLookups: false`.
 */
export function toolsAt(context: CommandContext, root: string, revision?: string): ToolSource {
  const tools = localTools({
    tree: gitTree(root, revision),
    cache: fileToolCache(toolCacheDir(context.env, context.home)),
    probes: fileProbeCache(probesDir(toolCacheDir(context.env, context.home))),
    env: toolEnv(context.env, [context.cwd, root]),
    fetch: fetchAllowed(context),
    packages: installedPackages(),
  });
  return { ...tools, ...registryAccess(context) };
}

/** Why the owner config turned registry lookups off, or undefined when it did not. */
export function registryLookupsOff(context: Pick<CommandContext, 'config'>): string | undefined {
  return context.config.owner?.tools?.registryLookups === false
    ? 'registry lookups are off (tools.registryLookups: false in the owner config)'
    : undefined;
}

/** The registry release lookup the owner config allows; undefined when lookups are off. */
export function packageReleases(context: CommandContext): PackageReleaseLookup | undefined {
  return registryLookupsOff(context) ? undefined : releasesFor(context);
}

function registryAccess(context: CommandContext): Pick<ToolSource, 'releases' | 'releasesOff'> {
  const off = registryLookupsOff(context);
  return off ? { releasesOff: off } : { releases: releasesFor(context) };
}

const lookups = new Map<string, PackageReleaseLookup>();

/**
 * One release lookup per cache directory, so every tree a command measures shares its fetches
 * and the run's lookup budget.
 */
function releasesFor(context: CommandContext): PackageReleaseLookup {
  const dir = releaseCacheDir(context.env, context.home);
  const seconds = context.config.owner?.tools?.registryBudgetSeconds;
  const budget = seconds === undefined ? {} : { budgetMs: seconds * 1000 };
  const lookup = lookups.get(dir) ?? packageReleaseLookup({ dir, ...budget });
  lookups.set(dir, lookup);
  return lookup;
}

/** In CI (`--ci`) tools come from the PATH only, unless the owner config sets `tools.fetchInCi`. */
export function fetchAllowed(context: Pick<CommandContext, 'config' | 'values'>): boolean {
  const tools = context.config.owner?.tools;
  return context.values.ci === true ? tools?.fetchInCi === true : tools?.fetch === true;
}
