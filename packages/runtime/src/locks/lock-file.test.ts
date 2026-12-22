import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, rmdir, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { acquireLock, LockBusy, withLock } from './lock-file.ts';
import { concurrently } from './processes.fixtures.ts';

const stale = (pid: number, start: string | null = null) => `${JSON.stringify({ pid, start })}\n`;
const gone = { alive: () => false, startOf: () => null };
const longAgo = new Date(Date.now() - 60_000);

describe('acquireLock', () => {
  it('takes a free lock, refuses a held one, and frees it on release', async () => {
    const path = join(await temporaryDirectory('tolva-lock-'), 'a.lock');
    const held = await acquireLock(path);
    const busy = await acquireLock(path).catch((error: unknown) => error);
    expect(busy).toBeInstanceOf(LockBusy);
    expect((busy as LockBusy).owner?.pid).toBe(process.pid);
    await held.release();
    expect(existsSync(path)).toBe(false);
    await (await acquireLock(path)).release();
  });

  it('reclaims a lock whose holder is gone or whose pid now belongs to another process', async () => {
    const dir = await temporaryDirectory('tolva-lock-');
    const gone = { alive: () => false, startOf: () => null };
    const reused = { alive: () => true, startOf: () => 'later' };
    await writeFile(join(dir, 'gone.lock'), stale(4242));
    await writeFile(join(dir, 'reused.lock'), stale(4242, 'earlier'));
    await (await acquireLock(join(dir, 'gone.lock'), { liveness: gone })).release();
    await (await acquireLock(join(dir, 'reused.lock'), { liveness: reused })).release();
    const live = { alive: () => true, startOf: () => 'earlier' };
    await writeFile(join(dir, 'live.lock'), stale(4242, 'earlier'));
    await expect(acquireLock(join(dir, 'live.lock'), { liveness: live })).rejects.toThrow(
      'held by pid 4242',
    );
  });

  it('waits for a live holder up to the limit', async () => {
    const path = join(await temporaryDirectory('tolva-lock-'), 'a.lock');
    const held = await acquireLock(path);
    setTimeout(() => void held.release(), 50);
    await (await acquireLock(path, { waitMs: 5_000, pollMs: 5 })).release();
  });

  it('lets one process at a time into the section across real processes', async () => {
    const dir = await temporaryDirectory('tolva-lock-');
    const module = new URL('./lock-file.fixtures.ts', import.meta.url);
    const exits = await concurrently(6, module, 'enterSection', [dir]);
    expect(exits.map((each) => each.stderr).join('')).toBe('');
    const log = (await readFile(join(dir, 'log'), 'utf8')).trim().split('\n');
    expect(log).toHaveLength(12);
    log.forEach((line, index) => expect(line.startsWith(index % 2 ? 'leave' : 'enter')).toBe(true));
  });
});

describe('unreadable locks and reclaim guards', () => {
  it('waits on an unreadable lock while it is fresh and reclaims it once old', async () => {
    const path = join(await temporaryDirectory('tolva-lock-'), 'a.lock');
    await writeFile(path, 'half-written');
    await expect(acquireLock(path)).rejects.toThrow('held by another process');
    await utimes(path, longAgo, longAgo);
    await (await acquireLock(path)).release();
  });

  it('clears a reclaim guard left behind by a crashed process', async () => {
    const path = join(await temporaryDirectory('tolva-lock-'), 'a.lock');
    await writeFile(path, stale(4242));
    await mkdir(`${path}.reclaim`);
    await utimes(`${path}.reclaim`, longAgo, longAgo);
    await (await acquireLock(path, { liveness: gone })).release();
    expect(existsSync(`${path}.reclaim`)).toBe(false);
  });

  it('waits while another process holds a fresh reclaim guard', async () => {
    const path = join(await temporaryDirectory('tolva-lock-'), 'a.lock');
    await writeFile(path, stale(4242));
    await mkdir(`${path}.reclaim`);
    setTimeout(() => void rmdir(`${path}.reclaim`), 30);
    await (await acquireLock(path, { liveness: gone })).release();
  });
});

describe('releaseSync', () => {
  it('frees the lock at once and ignores a lock already gone', async () => {
    const path = join(await temporaryDirectory('tolva-lock-'), 'a.lock');
    const held = await acquireLock(path);
    held.releaseSync();
    expect(existsSync(path)).toBe(false);
    expect(() => held.releaseSync()).not.toThrow();
  });
});

describe('withLock', () => {
  it('releases however the section ends', async () => {
    const dir = await temporaryDirectory('tolva-lock-');
    const path = join(dir, 'a.lock');
    await expect(withLock(path, () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    expect(await withLock(path, async () => appendFile(join(dir, 'x'), 'x').then(() => 1))).toBe(1);
    expect(existsSync(path)).toBe(false);
  });
});
