import {
  behaviorSurfaceAt,
  behaviorSurfaceTool,
  diffBehavior,
  type BehaviorSurface,
  type GainsOutcome,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { readsEngine, toolsAt, type ApiSources } from './api.ts';

/**
 * The entry points and test names of the head against `base`, read by the engine at both trees
 * when an active module reads the engine; skipped where none does, or the engine cannot run or fails.
 */
export async function gainsOutcome(
  ctx: CommandContext,
  revisions: { base: string; head: string },
  sources: Omit<ApiSources, 'entries'>,
): Promise<GainsOutcome> {
  if (!readsEngine(sources.modules)) return skipped('no active module reads tolva-metrics');
  const head = toolsAt(ctx, revisions.head, sources.bundles?.headBundle);
  const missing = await head.missing(behaviorSurfaceTool);
  if (missing) return skipped(missing);
  const base = toolsAt(ctx, revisions.base, sources.bundles?.baseBundle);
  try {
    const [before, after] = await Promise.all(
      [base, head].map((tools) => behaviorSurfaceAt(tools, sources.ecosystems)),
    );
    return measured(before, after);
  } catch (error) {
    return skipped(error instanceof Error ? error.message : String(error));
  }
}

function measured(before?: BehaviorSurface, after?: BehaviorSurface): GainsOutcome {
  const unmeasured = new Set([...(before?.unmeasured ?? []), ...(after?.unmeasured ?? [])]);
  const changes = diffBehavior(before?.files ?? [], after?.files ?? [], unmeasured);
  return {
    status: 'measured',
    ...changes,
    ...(unmeasured.size > 0 && { unmeasured: [...unmeasured].sort() }),
  };
}

function skipped(reason: string): GainsOutcome {
  return { status: 'skipped', added: [], removed: [], reason };
}
