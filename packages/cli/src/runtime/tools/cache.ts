import { createHash } from 'node:crypto';
import { readFile, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import type { ToolOutput, ToolRequirement } from '@tolva/core';
import { withLock } from '../locks/lock-file.ts';
import { singleFlight } from '../locks/mutex.ts';
import { writeFileAtomic } from '../storage/atomic.ts';

/** Tool outputs by tool, version, invocation, and the git tree they ran on. */
export interface ToolCache {
  get(tool: ToolRequirement, tree: string): Promise<ToolOutput | undefined>;
  set(tool: ToolRequirement, tree: string, output: ToolOutput): Promise<void>;
  /**
   * The cached output, else `make`'s, cached: one run per entry at a time. A caller asking while
   * the entry is being made waits for that run and reads its output instead of running again.
   */
  once(tool: ToolRequirement, tree: string, make: () => Promise<ToolOutput>): Promise<ToolOutput>;
}

/** How long a run waits for another process making the same entry: longer than a tool may run. */
export const entryLockWaitMs = 15 * 60_000;

/** Milliseconds since the epoch; tests pass a fake one. */
export type Clock = () => number;

/** Where tool outputs are cached: `$XDG_CACHE_HOME/tolva/tools`, `~/.cache/tolva/tools` by default. */
export function toolCacheDir(env: Record<string, string | undefined>, home: string): string {
  return join(env.XDG_CACHE_HOME ?? join(home, '.cache'), 'tolva', 'tools');
}

/**
 * A cache of one JSON file per entry, each written whole through a rename; an unreadable or expired
 * entry is a miss. Making an entry is single-flight within this process and, through a lock file
 * beside the entry, across processes.
 */
export function fileToolCache(dir: string, now: Clock = Date.now): ToolCache {
  const cache: Omit<ToolCache, 'once'> = {
    get: async (tool, tree) => {
      const path = entryPath(dir, tool, tree);
      const text = await readFile(path, 'utf8').catch(() => undefined);
      const entry = text === undefined ? undefined : parseEntry(text);
      if (!entry || !fresh(tool, entry, now)) return undefined;
      await touch(path, now());
      return entry.output;
    },
    set: async (tool, tree, output) => {
      const files = [...output.files.entries()];
      const text = JSON.stringify({ ...output, files, writtenAt: now() });
      await writeFileAtomic(entryPath(dir, tool, tree), text);
    },
  };
  return {
    ...cache,
    once: (tool, tree, make) => fileOnce(cache, entryPath(dir, tool, tree), [tool, tree], make),
  };
}

function fileOnce(
  cache: Omit<ToolCache, 'once'>,
  path: string,
  [tool, tree]: [ToolRequirement, string],
  make: () => Promise<ToolOutput>,
): Promise<ToolOutput> {
  const locked = () =>
    withLock(`${path}.lock`, () => cachedOrMade(cache, tool, tree, make), {
      waitMs: entryLockWaitMs,
      pollMs: 200,
    });
  return singleFlight(path, locked);
}

async function cachedOrMade(
  cache: Omit<ToolCache, 'once'>,
  tool: ToolRequirement,
  tree: string,
  make: () => Promise<ToolOutput>,
): Promise<ToolOutput> {
  const cached = await cache.get(tool, tree);
  if (cached) return cached;
  const output = await make();
  await cache.set(tool, tree, output);
  return output;
}

export function memoryToolCache(now: Clock = Date.now): ToolCache {
  const entries = new Map<string, Entry>();
  const flights = new Map<string, Promise<ToolOutput>>();
  const cache: Omit<ToolCache, 'once'> = {
    get: async (tool, tree) => {
      const entry = entries.get(entryKey(tool, tree));
      return entry && fresh(tool, entry, now) ? entry.output : undefined;
    },
    set: async (tool, tree, output) =>
      void entries.set(entryKey(tool, tree), { output, writtenAt: now() }),
  };
  const once: ToolCache['once'] = (tool, tree, make) => {
    const key = entryKey(tool, tree);
    const made = flights.get(key) ?? cachedOrMade(cache, tool, tree, make);
    flights.set(key, made);
    return made.finally(() => flights.delete(key));
  };
  return { ...cache, once };
}

/** A hit marks the file used, so pruning by size drops the least recently used entries first. */
async function touch(path: string, at: number): Promise<void> {
  const time = new Date(at);
  await utimes(path, time, time).catch(() => undefined);
}

interface Entry {
  output: ToolOutput;
  /** When the entry was written; entries cached before expiry existed have none. */
  writtenAt?: number;
}

function fresh(tool: ToolRequirement, entry: Entry, now: Clock): boolean {
  if (tool.cacheTtlMs === undefined) return true;
  return entry.writtenAt !== undefined && now() - entry.writtenAt < tool.cacheTtlMs;
}

function entryPath(dir: string, tool: ToolRequirement, tree: string): string {
  return join(dir, tool.name, tool.version, `${entryKey(tool, tree)}.json`);
}

function entryKey(tool: ToolRequirement, tree: string): string {
  return createHash('sha256')
    .update(JSON.stringify([tree, invocationOf(tool)]))
    .digest('hex');
}

/** One invocation of a tool: what it runs, with which arguments and generated files. */
export function invocationKey(tool: ToolRequirement): string {
  return JSON.stringify([tool.name, tool.version, invocationOf(tool)]);
}

function invocationOf(tool: ToolRequirement): unknown[] {
  const invocation = [tool.launcher, tool.package ?? '', ...tool.run];
  const withFiles = tool.files ? [...invocation, tool.files] : invocation;
  const placed = tool.cwd ? [...withFiles, { cwd: tool.cwd }] : withFiles;
  return tool.env ? [...placed, { env: tool.env }] : placed;
}

function parseEntry(text: string): Entry | undefined {
  try {
    const entry = JSON.parse(text) as {
      exitCode: number;
      stdout: string;
      stderr?: unknown;
      files: [string, string][];
      writtenAt?: unknown;
    };
    const { exitCode, stdout, stderr } = entry;
    const logged = typeof stderr === 'string' ? { stderr } : {};
    const output = { exitCode, stdout, ...logged, files: new Map(entry.files) };
    return typeof entry.writtenAt === 'number'
      ? { output, writtenAt: entry.writtenAt }
      : { output };
  } catch {
    return undefined;
  }
}
