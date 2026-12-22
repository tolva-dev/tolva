import { rmdirSync, rmSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { recordOwner } from '../locks/owner.ts';

/** The name of a run directory before its pid. */
export const runPrefix = 'run-';

/** In each run directory, its process's pid and start time, so a sweep never takes a live one. */
export const runOwnerFile = 'owner.json';

type Env = Record<string, string | undefined>;

const signals = ['SIGINT', 'SIGTERM'] as const;
const made = new Set<string>();
const bases = new Set<string>();
let installed = false;

/**
 * A new directory under this process's run directory, for a checkout, an index, or scratch
 * files. Callers remove it when done; whatever they leave goes with the run directory when the
 * process exits, or with a later sweep when it crashed.
 */
export async function tempDir(prefix: string): Promise<string> {
  installCleanup();
  const run = runDir();
  await mkdir(run, { recursive: true, mode: 0o700 });
  if (!made.has(run)) await recordOwner(run, runOwnerFile);
  made.add(run);
  return mkdtemp(join(run, prefix));
}

/**
 * The temp base, made if missing, for files several processes share there (subject locks); it is
 * removed when this process exits if nothing else is left in it.
 */
export async function sharedTempBase(env: Env = process.env): Promise<string> {
  installCleanup();
  const base = tempBase(env);
  await mkdir(base, { recursive: true, mode: 0o700 });
  bases.add(base);
  return base;
}

/** Every process's run directory sits here: `$TOLVA_TMP`, else `<os tmp>/tolva-<uid>`. */
export function tempBase(env: Env = process.env): string {
  return env.TOLVA_TMP ?? join(tmpdir(), `tolva-${process.getuid?.() ?? 'user'}`);
}

/** This process's run directory: `run-<pid>` under the base. */
export function runDir(env: Env = process.env, pid: number = process.pid): string {
  return join(tempBase(env), `${runPrefix}${pid}`);
}

/**
 * Removes the run directory when the process exits, and on SIGINT or SIGTERM when nothing else
 * handles the signal. The daemon handles both to drain, so its run directory goes once it has
 * drained and exits; a second signal finds only this handler and ends the process at once.
 */
export function installCleanup(): void {
  if (installed) return;
  installed = true;
  process.once('exit', removeTempDirs);
  signals.forEach((signal) => process.on(signal, onSignal));
}

/**
 * Removes the run directories, then each base too once no other process has anything there; a
 * later `tempDir` starts a new run directory. Exit and signals call it, and so does a host that
 * outlives its work and ends without either, such as a test worker the runner kills.
 */
export function removeTempDirs(): void {
  made.forEach((run) => rmSync(run, { recursive: true, force: true }));
  made.forEach((run) => removeIfEmpty(dirname(run)));
  bases.forEach(removeIfEmpty);
  made.clear();
  bases.clear();
}

function onSignal(signal: NodeJS.Signals): void {
  if (process.listenerCount(signal) > 1) return;
  removeTempDirs();
  signals.forEach((each) => process.off(each, onSignal));
  process.kill(process.pid, signal);
}

function removeIfEmpty(dir: string): void {
  try {
    rmdirSync(dir);
  } catch {
    // another process still has a run directory there
  }
}
