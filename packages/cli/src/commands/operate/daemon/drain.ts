import type { DaemonStatus, RunningItem } from '../../../runtime/daemon/status-file.ts';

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
  /** Whether it exited within the timeout. */
  exited: boolean;
  /**
   * Items it reported stuck that had not settled: cut short when it exited, or still running when
   * the timeout ended the wait (with the items still running then).
   */
  stuck: RunningItem[];
}

/** How long `--drain` waits by default: longer than the default deadlines of running items. */
export const defaultDrainTimeoutMs = 3 * 3_600_000;

/**
 * `operate:daemon --drain`: asks the running daemon to finish its running items and start none,
 * then waits until it has exited or the timeout passes. The daemon is found by the pid in its
 * status file, and the stuck items are read from the status it last wrote.
 */
export async function drainDaemon(
  deps: DrainDependencies,
  timeoutMs = defaultDrainTimeoutMs,
  pollMs = 1000,
): Promise<Drained> {
  const status = await deps.read();
  const pid = status && status.state !== 'stopped' && deps.alive(status.pid) ? status.pid : null;
  if (pid === null) return { pid, waitedMs: 0, exited: true, stuck: [] };
  const started = deps.now();
  deps.signal(pid);
  while (deps.alive(pid) && deps.now() - started < timeoutMs) await deps.wait(pollMs);
  const exited = !deps.alive(pid);
  return { pid, waitedMs: deps.now() - started, exited, stuck: left(await deps.read(), exited) };
}

function left(status: DaemonStatus | undefined, exited: boolean): RunningItem[] {
  if (!status) return [];
  return exited ? status.stuck : [...status.stuck, ...status.running];
}
