import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { removeTempDirs, runDir, runOwnerFile, tempBase, tempDir } from './temp.ts';
import { machine } from './storage.fixtures.ts';

const saved = process.env.TOLVA_TMP;

afterEach(() => {
  if (saved === undefined) delete process.env.TOLVA_TMP;
  else process.env.TOLVA_TMP = saved;
});

describe('tempBase', () => {
  it('is $TOLVA_TMP, else tolva-<uid> in the system temp directory', () => {
    expect(tempBase({ TOLVA_TMP: '/scratch' })).toBe('/scratch');
    expect(tempBase({})).toBe(join(tmpdir(), `tolva-${process.getuid?.() ?? 'user'}`));
    expect(runDir({ TOLVA_TMP: '/scratch' }, 42)).toBe('/scratch/run-42');
  });
});

describe('tempDir', () => {
  it("makes a new directory under this process's run directory", async () => {
    const { env } = await machine();
    process.env.TOLVA_TMP = env.TOLVA_TMP;
    const [first, second] = await Promise.all([tempDir('review-'), tempDir('review-')]);
    expect(first?.startsWith(join(env.TOLVA_TMP, `run-${process.pid}`, 'review-'))).toBe(true);
    expect(first).not.toBe(second);
    expect(existsSync(first ?? '')).toBe(true);
    await rm(runDir(process.env), { recursive: true, force: true });
    expect(existsSync(await tempDir('again-'))).toBe(true);
  });
});

describe('removeTempDirs', () => {
  it('removes the run directory and the empty base, and a later tempDir starts a new one', async () => {
    const { env } = await machine();
    process.env.TOLVA_TMP = env.TOLVA_TMP;
    const made = await tempDir('scratch-');
    removeTempDirs();
    expect([existsSync(made), existsSync(env.TOLVA_TMP)]).toEqual([false, false]);
    await tempDir('again-');
    expect(existsSync(join(runDir(process.env), runOwnerFile))).toBe(true);
    removeTempDirs();
  });
});

describe('run directory cleanup on a signal', () => {
  const onSignal = () => process.listeners('SIGTERM').findLast((each) => each.name === 'onSignal');

  /** A fresh module, so its handler is installed whatever files the worker ran before. */
  async function freshTemp() {
    vi.resetModules();
    return import('./temp.ts');
  }

  async function signalled(others: (() => void)[]) {
    const { env } = await machine();
    process.env.TOLVA_TMP = env.TOLVA_TMP;
    const made = await (await freshTemp()).tempDir('scratch-');
    const handler = onSignal();
    const saved = process.listeners('SIGTERM');
    const kill = vi.spyOn(process, 'kill').mockImplementation(() => true);
    process.removeAllListeners('SIGTERM');
    [handler, ...others].forEach((each) => each && process.on('SIGTERM', each));
    process.emit('SIGTERM', 'SIGTERM');
    const kept = process.listeners('SIGTERM').includes(handler as NodeJS.SignalsListener);
    process.removeAllListeners('SIGTERM');
    saved.forEach((each) => process.on('SIGTERM', each));
    return { made, kill, kept, base: env.TOLVA_TMP };
  }

  it('leaves the run directory to another handler of the signal', async () => {
    const { made, kill } = await signalled([() => undefined]);
    expect([existsSync(made), kill.mock.calls.length]).toEqual([true, 0]);
  });

  it('removes the run directory and the empty base, then raises the signal again', async () => {
    const { made, kill, kept, base } = await signalled([]);
    expect([existsSync(made), existsSync(base)]).toEqual([false, false]);
    expect(kill).toHaveBeenCalledWith(process.pid, 'SIGTERM');
    expect(kept).toBe(false);
  });
});
