import {
  apiSurfaceAt,
  apiSurfaceTool,
  diffApi,
  type ApiOutcome,
  type Ecosystem,
  type Module,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { toolSource } from '../../../runtime/tools/local.ts';

/**
 * The exported API of the head against `base` (the merge base, or the last release tag for a
 * candidate), read by the engine at both trees when an active module reads the engine; skipped
 * where none does, or the engine cannot run or fails.
 */
export async function apiOutcome(
  ctx: CommandContext,
  revisions: { base: string; head: string },
  sources: { modules: readonly Module[]; ecosystems: readonly Ecosystem[] },
): Promise<ApiOutcome> {
  if (!readsEngine(sources.modules)) return skipped('no active module reads tolva-metrics');
  const base = toolSource(ctx, ctx.cwd, revisions.base);
  const head = toolSource(ctx, ctx.cwd, revisions.head);
  const missing = await head.missing(apiSurfaceTool);
  if (missing) return skipped(missing);
  const { ecosystems } = sources;
  return Promise.all([apiSurfaceAt(base, ecosystems), apiSurfaceAt(head, ecosystems)])
    .then(([before, after]): ApiOutcome => ({
      status: 'measured',
      changes: diffApi(before, after),
    }))
    .catch((error: unknown) => skipped(error instanceof Error ? error.message : String(error)));
}

function readsEngine(modules: readonly Module[]): boolean {
  return modules
    .flatMap((module) => [module.requires, ...module.providers.map((each) => each.requires)])
    .some((requires) => requires?.tools?.some((tool) => tool.name === apiSurfaceTool.name));
}

function skipped(reason: string): ApiOutcome {
  return { status: 'skipped', changes: [], reason };
}
