import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { processAlive } from '../daemon/process.ts';
import { writeFileAtomic } from '../storage/atomic.ts';

/** A process as a lock or a directory records it: its pid and when it started, when known. */
export interface ProcessOwner {
  pid: number;
  /** The process's start time as the system reports it; null where it cannot be read. */
  start: string | null;
}

/** How liveness is checked; tests pass fakes. */
export interface Liveness {
  alive(pid: number): boolean;
  startOf(pid: number): string | null;
}

export const systemLiveness: Liveness = { alive: processAlive, startOf: startTimeOf };

let self: ProcessOwner | undefined;

/** This process as an owner. */
export function selfOwner(): ProcessOwner {
  self ??= { pid: process.pid, start: startTimeOf(process.pid) };
  return self;
}

/**
 * Whether the owner still runs: its pid is alive and, when both start times are known, it started
 * when it recorded, so a reused pid does not count as the owner.
 */
export function ownerAlive(owner: ProcessOwner, liveness: Liveness = systemLiveness): boolean {
  if (!liveness.alive(owner.pid)) return false;
  if (owner.start === null) return true;
  const start = liveness.startOf(owner.pid);
  return start === null || start === owner.start;
}

/** Whether `dir/file` names a live owner other than this process. */
export async function ownedByOther(
  dir: string,
  file: string,
  liveness: Liveness = systemLiveness,
): Promise<boolean> {
  const owner = parseOwner(await readFile(join(dir, file), 'utf8').catch(() => ''));
  return owner !== undefined && owner.pid !== process.pid && ownerAlive(owner, liveness);
}

/** The owner a file records, or undefined when it is not one. */
export function parseOwner(text: string): ProcessOwner | undefined {
  try {
    const value = JSON.parse(text) as Partial<ProcessOwner>;
    if (typeof value.pid !== 'number') return undefined;
    return { pid: value.pid, start: typeof value.start === 'string' ? value.start : null };
  } catch {
    return undefined;
  }
}

/** When a process started: `/proc` on Linux, `ps` elsewhere; null when neither answers. */
export function startTimeOf(pid: number): string | null {
  if (process.platform === 'win32') return null;
  return procStart(pid) ?? psStart(pid);
}

function procStart(pid: number): string | null {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] ?? null;
  } catch {
    return null;
  }
}

function psStart(pid: number): string | null {
  if (process.platform === 'linux') return null;
  try {
    const started = execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return started.trim() || null;
  } catch {
    return null;
  }
}

/** Records this process as the owner of `dir` in `dir/file`. */
export async function recordOwner(dir: string, file: string): Promise<void> {
  await writeFileAtomic(join(dir, file), `${JSON.stringify(selfOwner())}\n`);
}
