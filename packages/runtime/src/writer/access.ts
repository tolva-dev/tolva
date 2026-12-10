import { writeLimitsOf, type WriteAs } from '@tolva/core';
import { readOnly, type Forge, type ForgeView } from '@tolva/forge';
import type { CommandContext } from '../cli/command.ts';
import type { Config } from '../config/config.ts';
import { gitPusher } from './push.ts';
import { createWriter, type Writer } from './writer.ts';

/** What a command gets instead of a forge: reads through the view, writes through the writer. */
export interface WriteAccess {
  view: ForgeView;
  writer: Writer;
}

/**
 * Splits the forges a command opened into a read-only view and the writer that holds the write
 * methods. The view reads as the first identity given: `tolva`, else `person`.
 */
export function writeAccess(
  ctx: Pick<CommandContext, 'cwd' | 'dryRun' | 'events'> & { config?: Config },
  forges: Partial<Record<WriteAs, Forge>>,
): WriteAccess {
  const reader = forges.tolva ?? forges.person;
  if (!reader) throw new Error('writeAccess needs a forge');
  const { dryRun, events } = ctx;
  const limits = writeLimitsOf(ctx.config?.owner?.writes?.limits, ctx.config?.repo?.writes?.limits);
  return {
    view: readOnly(reader),
    writer: createWriter({ forges, dryRun, events, limits, push: gitPusher(ctx.cwd) }),
  };
}
