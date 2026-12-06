import { startCommands } from '@tolva/runtime/cli/start.ts';
import { commands } from './registry.ts';

/** Runs the CI command the process was started with; `main.ts` loads this after the compile cache. */
export async function start(): Promise<void> {
  await startCommands(commands);
}
