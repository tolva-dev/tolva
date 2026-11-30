import type { RunEvent } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { Config } from '../config/config.ts';
import { eventRecorder } from '../history/events.ts';
import { writeAccess, type WriteAccess } from './access.ts';

/** Write access over a fake forge, recording events into `events`. */
export function testAccess(
  forge: Forge,
  options: { dryRun?: boolean; events?: RunEvent[]; config?: Config } = {},
): WriteAccess {
  const events = eventRecorder((event) => options.events?.push(event));
  const { dryRun = false, config } = options;
  return writeAccess({ cwd: '/work', dryRun, events, ...(config && { config }) }, { tolva: forge });
}
