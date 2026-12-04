import { readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { processAlive } from '../daemon/process.ts';
import { runPrefix, tempBase } from './temp.ts';

/** A run directory under the temp base: the pid in its name and when it last changed. */
export interface RunDirectory {
  name: string;
  pid: number;
  mtimeMs: number;
}

export interface TempSweep {
  base?: string;
  now?: number;
  /** Run directories older than this are removed even when their pid is alive (it may be reused). */
  maxAgeMs?: number;
  alive?: (pid: number) => boolean;
  dryRun?: boolean;
}

export const defaultTempMaxAgeHours = 24;

const runName = new RegExp(`^${runPrefix}\\d+$`);

/** Pure: the run directories to remove, never this process's own. */
export function staleRunDirectories(
  dirs: readonly RunDirectory[],
  { now, maxAgeMs, alive }: Required<Pick<TempSweep, 'now' | 'maxAgeMs' | 'alive'>>,
  self: number = process.pid,
): RunDirectory[] {
  return dirs
    .filter((dir) => dir.pid !== self)
    .filter((dir) => !alive(dir.pid) || now - dir.mtimeMs > maxAgeMs);
}

/** Removes the run directories crashed or long-gone processes left; returns their paths. */
export async function sweepTempBase(options: TempSweep = {}): Promise<string[]> {
  const base = options.base ?? tempBase();
  const settings = {
    now: options.now ?? Date.now(),
    maxAgeMs: options.maxAgeMs ?? defaultTempMaxAgeHours * 3_600_000,
    alive: options.alive ?? processAlive,
  };
  const stale = staleRunDirectories(await runDirectories(base), settings);
  const paths = stale.map((dir) => join(base, dir.name));
  if (!options.dryRun)
    await Promise.all(paths.map((path) => rm(path, { recursive: true, force: true })));
  return paths;
}

async function runDirectories(base: string): Promise<RunDirectory[]> {
  const names = await readdir(base).catch(() => [] as string[]);
  const runs = names.filter((name) => runName.test(name));
  const read = await Promise.all(runs.map((name) => runDirectory(base, name)));
  return read.filter((dir): dir is RunDirectory => dir !== undefined);
}

async function runDirectory(base: string, name: string): Promise<RunDirectory | undefined> {
  const stats = await stat(join(base, name)).catch(() => undefined);
  if (!stats?.isDirectory()) return undefined;
  return { name, pid: Number(name.slice(runPrefix.length)), mtimeMs: stats.mtimeMs };
}
