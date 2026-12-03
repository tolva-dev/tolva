import type { Ecosystem, ReleaseCheck, ReleaseMarker } from '@tolva/core';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { packSmokes } from './pack.ts';

/**
 * What Verify checks only on a release candidate: the version it proposes, the tag it is compared
 * with, and the package smoke of each ecosystem. Undefined for every other pull request.
 */
export async function releaseCheck(
  ctx: CommandContext,
  marker: ReleaseMarker | undefined,
  head: string,
  ecosystems: readonly Ecosystem[],
): Promise<ReleaseCheck | undefined> {
  if (!marker) return undefined;
  const pack = await packSmokes(ctx, head, ecosystems);
  return { version: marker.version, ...(marker.since && { since: marker.since }), pack };
}
