import type { RunEvent } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { eventRecorder } from '../history/events.ts';
import { writeAccess, type WriteAccess } from './access.ts';

/** Write access over a fake forge, recording events into `events`. */
export function testAccess(
  forge: Forge,
  options: { dryRun?: boolean; events?: RunEvent[] } = {},
): WriteAccess {
  const events = eventRecorder((event) => options.events?.push(event));
  return writeAccess({ cwd: '/work', dryRun: options.dryRun ?? false, events }, { tolva: forge });
}
