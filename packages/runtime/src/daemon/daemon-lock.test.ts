import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { concurrently } from '../locks/processes.fixtures.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { daemonLockPath, lockDaemon } from './daemon-lock.ts';

describe('lockDaemon', () => {
  it('refuses a second daemon while the first holds the lock', async () => {
    const path = join(await temporaryDirectory('tolva-daemon-'), 'daemon.lock');
    const held = await lockDaemon(path);
    await expect(lockDaemon(path)).rejects.toThrow(
      `another daemon is running (pid ${process.pid})`,
    );
    await held.release();
    expect(existsSync(path)).toBe(false);
  });

  it('reclaims the lock a crashed daemon left', async () => {
    const path = join(await temporaryDirectory('tolva-daemon-'), 'daemon.lock');
    const module = new URL('./daemon-lock.fixtures.ts', import.meta.url);
    const [crashed] = await concurrently(1, module, 'crashHoldingLock', [path]);
    expect(crashed?.code).toBe(0);
    const left = JSON.parse(await readFile(path, 'utf8')) as { pid: number };
    expect(left.pid).not.toBe(process.pid);
    const held = await lockDaemon(path);
    expect(JSON.parse(await readFile(path, 'utf8'))).toMatchObject({ pid: process.pid });
    await held.release();
  });

  it('sits beside the status file', () => {
    expect(daemonLockPath({ TOLVA_DAEMON_STATUS: '/s/daemon.json' }, '/h')).toBe('/s/daemon.lock');
    expect(daemonLockPath({}, '/h')).toBe('/h/.local/state/tolva/daemon.lock');
  });
});
