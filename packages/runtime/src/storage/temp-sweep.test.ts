import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { startTimeOf } from '../locks/owner.ts';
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
    ['a live owner past the limit', { ...dir(20, 30), owner: { pid: 20, start: 's' } }, false],
    ['a reused pid', { ...dir(20, 1), owner: { pid: 20, start: 'before' } }, true],
    ['a gone owner', { ...dir(10, 1), owner: { pid: 10, start: 's' } }, true],
  ])('%s: removed %s', (_, run, removed) => {
    const alive = (pid: number) => pid !== 10;
    const settings = { now, maxAgeMs: 24 * hour, alive, startOf: () => 's' };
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

  it('keeps a live process run directory however old, and takes one whose pid was reused', async () => {
    const { env } = await machine();
    const base = env.TOLVA_TMP;
    const owned = async (start: string | null) => {
      const run = join(base, `run-${process.ppid}`);
      await mkdir(run, { recursive: true });
      await writeFile(join(run, 'owner.json'), JSON.stringify({ pid: process.ppid, start }));
      await age(run, 30);
      return run;
    };
    const run = await owned(startTimeOf(process.ppid));
    expect(await sweepTempBase({ base, now, dryRun: true })).toEqual([]);
    if (startTimeOf(process.ppid) === null) return;
    await owned('another process');
    expect(await sweepTempBase({ base, now, dryRun: true })).toEqual([run]);
  });
});
