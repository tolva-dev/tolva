import { glob, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import type { ArtifactFiles, CoverageCommand } from '@tolva/core';
import { directoryArtifacts } from '../../../runtime/forge/artifacts.ts';

/** Creates the report directory with the command's support files in it; their names. */
export async function prepareDirectory(
  directory: string,
  command: CoverageCommand,
): Promise<Set<string>> {
  await mkdir(directory, { recursive: true });
  const files = Object.entries(command.files?.(directory) ?? {});
  await Promise.all(files.map(([name, text]) => writeFile(join(directory, name), text)));
  return new Set(files.map(([name]) => name));
}

/** The reports written into the directory, support files left out, and at the command's globs. */
export async function reportFiles(
  path: string,
  directory: string,
  { command, support }: { command: CoverageCommand; support: Set<string> },
): Promise<ArtifactFiles> {
  const written = await directoryArtifacts(dirname(directory)).get(basename(directory));
  const reports = [...(written ?? [])].filter(([name]) => !support.has(name));
  return new Map([...reports, ...(await worktreeReports(path, command.reports ?? []))]);
}

const skipped = (path: string) => ['node_modules', '.git'].includes(basename(path));

/** Report files inside the worktree, ignored ones included (build output usually is). */
async function worktreeReports(path: string, patterns: string[]): Promise<[string, string][]> {
  if (patterns.length === 0) return [];
  const files: string[] = [];
  for await (const file of glob(patterns, { cwd: path, exclude: skipped })) files.push(file);
  files.sort();
  const texts = await Promise.all(files.map((file) => readFile(join(path, file), 'utf8')));
  return files.map((file, index) => [file, texts[index] ?? '']);
}
