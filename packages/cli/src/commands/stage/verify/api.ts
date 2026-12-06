import {
  apiSurfaceAt,
  apiSurfaceTool,
  diffApi,
  publicPaths,
  type ApiOutcome,
  type ApiSurface,
  type Ecosystem,
  type Module,
  type ToolSource,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { toolSource } from '../../../runtime/tools/local.ts';
import { noBundle, type BundledTools } from '../../../runtime/measure/bundled-tools.ts';
import type { ChangeBundles } from './bundles.ts';

export interface ApiSources {
  modules: readonly Module[];
  ecosystems: readonly Ecosystem[];
  /** `api.entries` from the base branch, in place of the ecosystems' entries. */
  entries?: readonly string[] | undefined;
  /** The measurement bundles of the head and the base, whose engine runs answer before it runs. */
  bundles?: ChangeBundles;
}

/**
 * The exported API of the head against `base` (the merge base, or the last release tag for a
 * candidate), read by the engine at both trees when an active module reads the engine, each
 * change public where its file is reachable from an entry of that tree; skipped where no module
 * reads the engine, or the engine cannot run or fails.
 */
export async function apiOutcome(
  ctx: CommandContext,
  revisions: { base: string; head: string },
  sources: ApiSources,
): Promise<ApiOutcome> {
  if (!readsEngine(sources.modules)) return skipped('no active module reads tolva-metrics');
  const head = toolsAt(ctx, revisions.head, sources.bundles?.headBundle);
  const missing = await head.missing(apiSurfaceTool);
  if (missing) return skipped(missing);
  const base = toolsAt(ctx, revisions.base, sources.bundles?.baseBundle);
  const sides = [
    surface(ctx, revisions.base, base, sources),
    surface(ctx, revisions.head, head, sources),
  ] as const;
  return Promise.all(sides)
    .then(([before, after]) => measured(before, after))
    .catch((error: unknown) => skipped(error instanceof Error ? error.message : String(error)));
}

/** The signatures at one tree, the files whose exports are public there, and those not read. */
interface Surface extends ApiSurface {
  public: Set<string>;
}

/** The changes between the trees, leaving out the files either could not measure. */
function measured(before: Surface, after: Surface): ApiOutcome {
  const unmeasured = new Set([...before.unmeasured, ...after.unmeasured]);
  const scope = { base: before.public, head: after.public };
  const changes = diffApi(before.files, after.files, scope, unmeasured);
  return {
    status: 'measured',
    changes,
    ...(unmeasured.size > 0 && { unmeasured: [...unmeasured].sort() }),
  };
}

async function surface(
  ctx: CommandContext,
  revision: string,
  tools: ToolSource,
  sources: ApiSources,
): Promise<Surface> {
  const read = await apiSurfaceAt(tools, sources.ecosystems);
  const entries =
    sources.entries ?? (await ecosystemEntries(ctx.cwd, revision, sources.ecosystems));
  return { ...read, public: publicPaths(read.files, entries) };
}

async function ecosystemEntries(
  root: string,
  revision: string,
  ecosystems: readonly Ecosystem[],
): Promise<string[]> {
  const fs = await gitFileSystem(root, revision);
  const lists = await Promise.all(ecosystems.map((each) => each.apiEntries?.(fs) ?? []));
  return lists.flat();
}

/** The tools at a revision, answered first by its bundle; without one, no bundle at all. */
export function toolsAt(ctx: CommandContext, revision: string, bundle?: BundledTools): ToolSource {
  return toolSource(ctx, ctx.cwd, revision, bundle ?? noBundle);
}

/** Whether an active module reads tolva-metrics, so its subcommands may run. */
export function readsEngine(modules: readonly Module[]): boolean {
  return modules
    .flatMap((module) => [module.requires, ...module.providers.map((each) => each.requires)])
    .some((requires) => requires?.tools?.some((tool) => tool.name === apiSurfaceTool.name));
}

function skipped(reason: string): ApiOutcome {
  return { status: 'skipped', changes: [], reason };
}
