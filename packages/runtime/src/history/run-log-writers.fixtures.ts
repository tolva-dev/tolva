import { commandRun } from './run-log.fixtures.ts';
import { openRunLog } from './run-log.ts';

/** One process opening a (possibly new) run log at `startAt` and appending `count` events. */
export async function appendEvents(
  path: string,
  count: number,
  startAt: number,
  index: number,
): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, startAt - Date.now())));
  const log = openRunLog(path);
  const event = { at: new Date().toISOString(), repo: `o/r${index}`, command: 'check', code: 0 };
  Array.from({ length: count }, () => log.append(commandRun(event)));
  log.close();
}
