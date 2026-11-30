import { matchesGlob } from 'node:path';
import type { Module } from '../contracts/module.ts';
import type { IgnoreFile } from '../contracts/plugin.ts';
import type { TransitionFinding } from './transition.ts';

/** One changed file's content before and after the change; absent where the file is not. */
export interface FileVersions {
  path: string;
  before?: string | undefined;
  after?: string | undefined;
}

/** The ignore files the modules' tools read under the modules' config sections. */
export function readIgnoreFiles(
  modules: readonly Module[],
  config: Readonly<Record<string, unknown>> = {},
): IgnoreFile[] {
  return modules.flatMap((module) =>
    (module.ignoreFiles ?? []).filter((file) => optedIn(file, config[module.id])),
  );
}

function optedIn(file: IgnoreFile, section: unknown): boolean {
  return (
    file.optIn === undefined ||
    (section as Record<string, unknown> | undefined)?.[file.optIn] === true
  );
}

/** The changed paths some tool reads ignores from. */
export function ignoreFilePaths(paths: readonly string[], files: readonly IgnoreFile[]): string[] {
  return paths.filter((path) => files.some((file) => matching(file, path)));
}

/** One finding per changed ignore file that declares ignores its base did not. */
export function addedIgnores(
  changes: readonly FileVersions[],
  files: readonly IgnoreFile[],
): TransitionFinding[] {
  return changes.flatMap((change) =>
    files.filter((file) => matching(file, change.path)).flatMap((file) => added(file, change)),
  );
}

function added(file: IgnoreFile, change: FileVersions): TransitionFinding[] {
  const before = new Set(entriesOf(file, change.path, change.before));
  const added = [...new Set(entriesOf(file, change.path, change.after))].filter(
    (entry) => !before.has(entry),
  );
  if (added.length === 0) return [];
  const list = added.map((entry) => `\`${entry}\``).join(', ');
  return [
    { check: 'ignores-added', path: change.path, message: `adds ${file.tool} ignores: ${list}` },
  ];
}

/** A file the tool's part cannot parse declares no ignores, as the tool would reject it too. */
function entriesOf(file: IgnoreFile, path: string, content: string | undefined): string[] {
  if (content === undefined) return [];
  try {
    return file.entries(content, path);
  } catch {
    return [];
  }
}

function matching(file: IgnoreFile, path: string): boolean {
  return file.paths.some((pattern) => matchesGlob(path, pattern));
}
