import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { stopSignal } from '@tolva/runtime/cli/stop.ts';
import { processAlive } from '@tolva/runtime/daemon/process.ts';
import { daemonStatusPath, readDaemonStatus } from '@tolva/runtime/daemon/status-file.ts';
import { defaultDrainTimeoutMs, drainDaemon } from './drain.ts';
import { parseSeconds } from './options.ts';
import type { DaemonResult } from './result.ts';

/** `--drain`: asks the daemon running on this machine to drain, and waits until it exited. */
export async function drainCommand(ctx: CommandContext): Promise<DaemonResult> {
  const path = daemonStatusPath(ctx.env, ctx.home);
  const stop = stopSignal();
  const timeout = parseSeconds('timeout', ctx.values.timeout, defaultDrainTimeoutMs / 1000);
  const drained = await drainDaemon(
    {
      read: () => readDaemonStatus(path),
      signal: (pid) => process.kill(pid, 'SIGTERM'),
      alive: (pid) => !stop.stopping() && processAlive(pid),
      wait: stop.wait,
      now: Date.now,
    },
    timeout * 1000,
  );
  stop.dispose();
  return { passes: 0, drained };
}
