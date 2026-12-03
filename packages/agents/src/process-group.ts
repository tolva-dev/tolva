import type { ChildProcess } from 'node:child_process';

/** Process groups are a POSIX notion; elsewhere only the child itself is signalled. */
export const groupsSupported = process.platform !== 'win32';

export const killGraceMs = 2000;

/**
 * Asks the child (and with `group`, every process in its group) to stop, then kills whatever is
 * left after a grace period. Returns a function cancelling the forced kill.
 */
export function terminate(child: ChildProcess, group: boolean): () => void {
  signal(child, group, 'SIGTERM');
  const timer = setTimeout(() => signal(child, group, 'SIGKILL'), killGraceMs);
  timer.unref();
  return () => clearTimeout(timer);
}

function signal(child: ChildProcess, group: boolean, name: NodeJS.Signals): void {
  try {
    if (group && child.pid !== undefined) process.kill(-child.pid, name);
    else child.kill(name);
  } catch {
    // The process or its group is already gone.
  }
}
