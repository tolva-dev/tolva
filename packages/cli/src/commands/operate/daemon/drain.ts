import type { DaemonStatus } from '../../../runtime/daemon/status-file.ts';

export interface DrainDependencies {
  read(): Promise<DaemonStatus | undefined>;
  /** Asks the process to stop: SIGTERM, which drains. */
  signal(pid: number): void;
  alive(pid: number): boolean;
  wait(ms: number): Promise<unknown>;
  now(): number;
}

export interface Drained {
  /** The daemon asked to drain; null when none was running. */
  pid: number | null;
  waitedMs: number;
}

/**
 * `operate:daemon --drain`: asks the running daemon to finish its running items and start none,
 * then waits until it has exited. The daemon is found by the pid in its status file.
 */
export async function drainDaemon(deps: DrainDependencies, pollMs = 1000): Promise<Drained> {
  const status = await deps.read();
  const pid = status && status.state !== 'stopped' && deps.alive(status.pid) ? status.pid : null;
  if (pid === null) return { pid, waitedMs: 0 };
  const started = deps.now();
  deps.signal(pid);
  while (deps.alive(pid)) await deps.wait(pollMs);
  return { pid, waitedMs: deps.now() - started };
}

/** Whether a process with the pid exists; one owned by another user counts. */
export function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}
