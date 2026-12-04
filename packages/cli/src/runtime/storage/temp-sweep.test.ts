import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { staleRunDirectories, sweepTempBase, type RunDirectory } from './temp-sweep.ts';
import { age, day, machine, now } from './storage.fixtures.ts';

const hour = 3_600_000;
const dir = (pid: number, ageHours: number): RunDirectory => ({
  name: `run-${pid}`,
  pid,
  mtimeMs: now - ageHours * hour,
});

describe('staleRunDirectories', () => {
  it.each<[string, RunDirectory, boolean]>([
    ['a dead process', dir(10, 1), true],
    ['a live process', dir(20, 1), false],
    ['a live pid untouched past the limit', dir(20, 30), true],
    ['this process, however old', dir(30, 100), false],
  ])('%s: removed %s', (_, run, removed) => {
    const settings = { now, maxAgeMs: 24 * hour, alive: (pid: number) => pid !== 10 };
    expect(staleRunDirectories([run], settings, 30)).toEqual(removed ? [run] : []);
  });
});

describe('sweepTempBase', () => {
  it('removes run directories of gone processes and leaves everything else', async () => {
    const { env } = await machine();
    const base = env.TOLVA_TMP;
    const make = async (name: string) => (
      await mkdir(join(base, name), { recursive: true }),
      join(base, name)
    );
    const [dead, live, other] = await Promise.all([
      make('run-10'),
      make('run-20'),
      make('keep-me'),
    ]);
    await Promise.all([dead, live, other].map((path) => age(path, 0)));
    const options = { base, now: now + day / 2, alive: (pid: number) => pid === 20 };
    expect(await sweepTempBase({ ...options, dryRun: true })).toEqual([dead]);
    expect(existsSync(dead)).toBe(true);
    expect(await sweepTempBase(options)).toEqual([dead]);
    expect([dead, live, other].map((path) => existsSync(path))).toEqual([false, true, true]);
    expect(await sweepTempBase({ base: join(base, 'missing') })).toEqual([]);
  });
});
