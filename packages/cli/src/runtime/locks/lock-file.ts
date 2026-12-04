import { randomUUID } from 'node:crypto';
import { readFileSync, unlinkSync } from 'node:fs';
import { mkdir, readFile, rmdir, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ownerAlive, parseOwner, selfOwner, systemLiveness, type Liveness } from './owner.ts';
import type { ProcessOwner } from './owner.ts';

/** A held lock; releasing it twice, or after another process reclaimed it, does nothing. */
export interface HeldLock {
  release(): Promise<void>;
  /** Releases at once, for an exit handler. */
  releaseSync(): void;
}

export interface LockOptions {
  /** How long to wait for a live holder; 0 fails at once. */
  waitMs?: number;
  pollMs?: number;
  liveness?: Liveness;
}

/** The lock is held by a live process. */
export class LockBusy extends Error {
  readonly path: string;
  readonly owner: ProcessOwner | undefined;

  constructor(path: string, owner: ProcessOwner | undefined) {
    super(`${path} is held by ${owner ? `pid ${owner.pid}` : 'another process'}`);
    this.path = path;
    this.owner = owner;
  }
}

/**
 * Takes the lock file at `path` (created with O_EXCL), recording this process's pid and start time.
 * A lock whose holder is gone, or whose pid now belongs to another process, is reclaimed; a live
 * holder is waited for up to `waitMs`, then `LockBusy` is thrown.
 */
export async function acquireLock(path: string, options: LockOptions = {}): Promise<HeldLock> {
  const deadline = Date.now() + (options.waitMs ?? 0);
  await mkdir(dirname(path), { recursive: true });
  for (;;) {
    const taken = await tryLock(path, options.liveness ?? systemLiveness);
    if (!(taken instanceof LockBusy)) return taken;
    if (Date.now() >= deadline) throw taken;
    await pause(Math.min(options.pollMs ?? 50, Math.max(1, deadline - Date.now())));
  }
}

/** Runs `use` holding the lock, releasing it however `use` ends. */
export async function withLock<T>(
  path: string,
  use: () => Promise<T>,
  options: LockOptions = {},
): Promise<T> {
  const held = await acquireLock(path, options);
  try {
    return await use();
  } finally {
    await held.release();
  }
}

async function tryLock(path: string, liveness: Liveness): Promise<HeldLock | LockBusy> {
  const token = randomUUID();
  const created = await create(path, token);
  if (created) return heldLock(path, token);
  const owner = await currentOwner(path);
  if (owner === 'missing') return tryLock(path, liveness);
  if (owner && ownerAlive(owner, liveness)) return new LockBusy(path, owner);
  if (owner === undefined && !(await abandoned(path))) return new LockBusy(path, undefined);
  await reclaim(path, owner);
  return tryLock(path, liveness);
}

async function create(path: string, token: string): Promise<boolean> {
  const body = `${JSON.stringify({ ...selfOwner(), token, at: new Date().toISOString() })}\n`;
  return writeFile(path, body, { flag: 'wx', mode: 0o600 }).then(
    () => true,
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'EEXIST') return false;
      throw error;
    },
  );
}

function heldLock(path: string, token: string): HeldLock {
  return {
    release: async () => {
      if ((await readFile(path, 'utf8').catch(() => '')).includes(token))
        await unlink(path).catch(() => undefined);
    },
    releaseSync: () => {
      try {
        if (readFileSync(path, 'utf8').includes(token)) unlinkSync(path);
      } catch {
        // already gone
      }
    },
  };
}

/** The holder, 'missing' when the lock went meanwhile, undefined while it is unreadable. */
async function currentOwner(path: string): Promise<ProcessOwner | 'missing' | undefined> {
  const text = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) =>
    error.code === 'ENOENT' ? null : '',
  );
  return text === null ? 'missing' : parseOwner(text);
}

/** An unreadable lock counts as abandoned once it is older than a holder takes to write it. */
async function abandoned(path: string): Promise<boolean> {
  const stats = await stat(path).catch(() => undefined);
  return stats === undefined || Date.now() - stats.mtimeMs > unreadableGraceMs;
}

const unreadableGraceMs = 5_000;

/**
 * Removes a stale lock under a reclaim directory, so two processes reclaiming at once cannot remove
 * a lock the first already took anew; the holder is read again under it.
 */
async function reclaim(path: string, judged: ProcessOwner | undefined): Promise<void> {
  const guard = `${path}.reclaim`;
  const entered = await mkdir(guard).then(
    () => true,
    () => false,
  );
  if (!entered) return clearAbandonedGuard(guard);
  try {
    const owner = await currentOwner(path);
    if (owner !== 'missing' && owner?.pid === judged?.pid && owner?.start === judged?.start)
      await unlink(path).catch(() => undefined);
  } finally {
    await rmdir(guard).catch(() => undefined);
  }
}

async function clearAbandonedGuard(guard: string): Promise<void> {
  const stats = await stat(guard).catch(() => undefined);
  if (stats && Date.now() - stats.mtimeMs > unreadableGraceMs)
    await rmdir(guard).catch(() => undefined);
  else await pause(10);
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
