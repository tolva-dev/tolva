import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runDir, tempBase, tempDir } from './temp.ts';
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
