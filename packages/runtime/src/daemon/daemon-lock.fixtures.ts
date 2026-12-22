import { acquireLock } from '../locks/lock-file.ts';

/** A daemon that took its lock and crashed: the lock file stays, naming a pid that is gone. */
export async function crashHoldingLock(path: string): Promise<void> {
  await acquireLock(path);
}
