import { readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { processAlive } from '../daemon/process.ts';
import { ownerAlive, parseOwner, startTimeOf, type ProcessOwner } from '../locks/owner.ts';
import { runOwnerFile, runPrefix, tempBase } from './temp.ts';

/** A run directory under the temp base: the pid in its name and when it last changed. */
export interface RunDirectory {
  name: string;
  pid: number;
  mtimeMs: number;
  /** The process its owner file records; none for a directory made before owner files. */
  owner?: ProcessOwner | undefined;
}

export interface TempSweep {
  base?: string;
  now?: number;
  /**
   * Run directories without an owner file older than this are removed even when their pid is alive
   * (it may be reused); one whose owner file names a live process is never removed.
   */
  maxAgeMs?: number;
  alive?: (pid: number) => boolean;
  startOf?: (pid: number) => string | null;
  dryRun?: boolean;
}

type Settings = Required<Pick<TempSweep, 'now' | 'maxAgeMs' | 'alive'>> &
  Pick<TempSweep, 'startOf'>;

export const defaultTempMaxAgeHours = 24;

const runName = new RegExp(`^${runPrefix}\\d+$`);

/**
 * Pure: the run directories to remove, never this process's own nor one a live process owns: its
 * owner file names a pid that is alive and started when recorded, however long it has run.
 */
export function staleRunDirectories(
  dirs: readonly RunDirectory[],
  settings: Settings,
  self: number = process.pid,
): RunDirectory[] {
  return dirs.filter((dir) => dir.pid !== self && !liveRun(dir, settings));
}

function liveRun(dir: RunDirectory, { now, maxAgeMs, alive, startOf }: Settings): boolean {
  if (dir.owner) return ownerAlive(dir.owner, { alive, startOf: startOf ?? startTimeOf });
  return alive(dir.pid) && now - dir.mtimeMs <= maxAgeMs;
}

/** Removes the run directories crashed or long-gone processes left; returns their paths. */
export async function sweepTempBase(options: TempSweep = {}): Promise<string[]> {
  const base = options.base ?? tempBase();
  const settings = {
    now: options.now ?? Date.now(),
    maxAgeMs: options.maxAgeMs ?? defaultTempMaxAgeHours * 3_600_000,
    alive: options.alive ?? processAlive,
    ...(options.startOf && { startOf: options.startOf }),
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
  const owner = parseOwner(await readFile(join(base, name, runOwnerFile), 'utf8').catch(() => ''));
  const pid = Number(name.slice(runPrefix.length));
  return { name, pid, mtimeMs: stats.mtimeMs, ...(owner?.pid === pid && { owner }) };
}
