import { dirname, join } from 'node:path';
import { CliError } from '../cli/errors.ts';
import { acquireLock, LockBusy, type HeldLock } from '../locks/lock-file.ts';
import type { Liveness } from '../locks/owner.ts';
import { daemonStatusPath } from './status-file.ts';

type Env = Record<string, string | undefined>;

/** `daemon.lock` beside the status file: held by the one daemon running for this state directory. */
export function daemonLockPath(env: Env, home: string): string {
  return join(dirname(daemonStatusPath(env, home)), 'daemon.lock');
}

/**
 * Takes the daemon lock, so a second daemon refuses to start instead of sweeping the same clones
 * and run log; a lock a crashed daemon left (its pid gone or reused) is reclaimed. Released when
 * the process exits, however it exits.
 */
export async function lockDaemon(path: string, liveness?: Liveness): Promise<HeldLock> {
  const held = await acquireLock(path, liveness ? { liveness } : {}).catch((error: unknown) => {
    if (!(error instanceof LockBusy)) throw error;
    const pid = error.owner ? ` (pid ${error.owner.pid})` : '';
    throw new CliError(`another daemon is running${pid}; stop it or wait for it to drain`);
  });
  process.once('exit', held.releaseSync);
  return {
    release: async () => {
      process.off('exit', held.releaseSync);
      await held.release();
    },
    releaseSync: held.releaseSync,
  };
}
