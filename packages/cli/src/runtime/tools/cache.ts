import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { ToolOutput, ToolRequirement } from '@tolva/core';

/** Tool outputs by tool, version, invocation, and the git tree they ran on. */
export interface ToolCache {
  get(tool: ToolRequirement, tree: string): Promise<ToolOutput | undefined>;
  set(tool: ToolRequirement, tree: string, output: ToolOutput): Promise<void>;
}

/** Where tool outputs are cached: `$XDG_CACHE_HOME/tolva/tools`, `~/.cache/tolva/tools` by default. */
export function toolCacheDir(env: Record<string, string | undefined>, home: string): string {
  return join(env.XDG_CACHE_HOME ?? join(home, '.cache'), 'tolva', 'tools');
}

/** A cache of one JSON file per entry; an unreadable entry is a miss. */
export function fileToolCache(dir: string): ToolCache {
  return {
    get: async (tool, tree) => {
      const text = await readFile(entryPath(dir, tool, tree), 'utf8').catch(() => undefined);
      return text === undefined ? undefined : parseEntry(text);
    },
    set: async (tool, tree, output) => {
      const path = entryPath(dir, tool, tree);
      await mkdir(dirname(path), { recursive: true });
      const files = [...output.files.entries()];
      await writeFile(path, JSON.stringify({ ...output, files }));
    },
  };
}

export function memoryToolCache(): ToolCache {
  const entries = new Map<string, ToolOutput>();
  return {
    get: async (tool, tree) => entries.get(entryKey(tool, tree)),
    set: async (tool, tree, output) => void entries.set(entryKey(tool, tree), output),
  };
}

function entryPath(dir: string, tool: ToolRequirement, tree: string): string {
  return join(dir, tool.name, tool.version, `${entryKey(tool, tree)}.json`);
}

function entryKey(tool: ToolRequirement, tree: string): string {
  const invocation = [tool.launcher, tool.package ?? '', ...tool.run];
  return createHash('sha256')
    .update(JSON.stringify([tree, invocation]))
    .digest('hex');
}

function parseEntry(text: string): ToolOutput | undefined {
  try {
    const entry = JSON.parse(text) as {
      exitCode: number;
      stdout: string;
      files: [string, string][];
    };
    return { exitCode: entry.exitCode, stdout: entry.stdout, files: new Map(entry.files) };
  } catch {
    return undefined;
  }
}
