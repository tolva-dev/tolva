import { createHash } from 'node:crypto';
import { mkdir, readFile, utimes, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { ToolOutput, ToolRequirement } from '@tolva/core';

/** Tool outputs by tool, version, invocation, and the git tree they ran on. */
export interface ToolCache {
  get(tool: ToolRequirement, tree: string): Promise<ToolOutput | undefined>;
  set(tool: ToolRequirement, tree: string, output: ToolOutput): Promise<void>;
}

/** Milliseconds since the epoch; tests pass a fake one. */
export type Clock = () => number;

/** Where tool outputs are cached: `$XDG_CACHE_HOME/tolva/tools`, `~/.cache/tolva/tools` by default. */
export function toolCacheDir(env: Record<string, string | undefined>, home: string): string {
  return join(env.XDG_CACHE_HOME ?? join(home, '.cache'), 'tolva', 'tools');
}

/** A cache of one JSON file per entry; an unreadable or expired entry is a miss. */
export function fileToolCache(dir: string, now: Clock = Date.now): ToolCache {
  return {
    get: async (tool, tree) => {
      const path = entryPath(dir, tool, tree);
      const text = await readFile(path, 'utf8').catch(() => undefined);
      const entry = text === undefined ? undefined : parseEntry(text);
      if (!entry || !fresh(tool, entry, now)) return undefined;
      await touch(path, now());
      return entry.output;
    },
    set: async (tool, tree, output) => {
      const path = entryPath(dir, tool, tree);
      await mkdir(dirname(path), { recursive: true });
      const files = [...output.files.entries()];
      await writeFile(path, JSON.stringify({ ...output, files, writtenAt: now() }));
    },
  };
}

export function memoryToolCache(now: Clock = Date.now): ToolCache {
  const entries = new Map<string, Entry>();
  return {
    get: async (tool, tree) => {
      const entry = entries.get(entryKey(tool, tree));
      return entry && fresh(tool, entry, now) ? entry.output : undefined;
    },
    set: async (tool, tree, output) =>
      void entries.set(entryKey(tool, tree), { output, writtenAt: now() }),
  };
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
