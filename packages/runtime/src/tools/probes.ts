import { createHash } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { writeFileAtomic } from '../storage/atomic.ts';
import { onPath } from './executable.ts';
import type { Launch } from './launch.ts';

/** A tool's version output, kept by the files that produced it. */
export interface ProbeCache {
  output(
    probe: { launch: Launch; args: string[]; env: Record<string, string> },
    run: () => Promise<string | undefined>,
  ): Promise<string | undefined>;
}

const probeTtlMs = 7 * 24 * 60 * 60_000;

const searchable = process.platform !== 'win32';

/**
 * Version probes kept on disk, one JSON file each, so a process does not start every tool to ask
 * its version again: keyed by the executable the PATH finds and every file the launch names, each
 * by its real path, size, inode, and modification time, and by the PATH. Only a probe that answered
 * is kept, so a tool installed meanwhile is found. A command the PATH does not have answers nothing
 * without starting it, except on Windows, where a launcher may be a `.cmd` the PATH lookup skips.
 */
export function fileProbeCache(dir: string, now: () => number = Date.now): ProbeCache {
  return {
    output: async ({ launch, args, env }, run) => {
      const files = await launchFiles(launch, env).catch(() => null);
      if (files === undefined && searchable) return undefined;
      if (!files) return run();
      const path = join(dir, `${digest([files, launch.prefix, args, env.PATH ?? ''])}.json`);
      const kept = await readKept(path, now());
      if (kept !== undefined) return kept;
      const output = await run();
      if (output !== undefined) await keep(path, { writtenAt: now(), output });
      return output;
    },
  };
}

/** Where version probes are kept: beside the tool outputs, under the same size and age budget. */
export function probesDir(toolCache: string): string {
  return join(toolCache, '.probes');
}

async function launchFiles(launch: Launch, env: Record<string, string>) {
  const command = isAbsolute(launch.command) ? launch.command : await onPath(launch.command, env);
  if (command === undefined) return undefined;
  const named = launch.prefix.filter((each) => isAbsolute(each));
  return Promise.all([command, ...named].map(fileIdentity));
}

async function fileIdentity(path: string) {
  const real = await realpath(path);
  const { size, ino, mtimeMs } = await stat(real);
  return [real, size, ino, mtimeMs];
}

async function readKept(path: string, at: number): Promise<string | undefined> {
  const text = await readFile(path, 'utf8').catch(() => undefined);
  if (text === undefined) return undefined;
  try {
    const { writtenAt, output } = JSON.parse(text) as { writtenAt: number; output: string };
    return writtenAt <= at && at - writtenAt < probeTtlMs ? output : undefined;
  } catch {
    return undefined;
  }
}

async function keep(path: string, entry: { writtenAt: number; output: string }) {
  await writeFileAtomic(path, JSON.stringify(entry)).catch(() => undefined);
}

function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
