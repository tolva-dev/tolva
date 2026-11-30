import {
  blobUpdates,
  lineEntries,
  pairedUpdates,
  type ChangedLines,
  type DependencyUpdate,
  type EntryParser,
} from '@tolva/plugin';
import { catalogEntries } from './catalog.ts';

const lockLine = /^([\w.-]+:[\w.-]+):([^:=\s]+)=/;
const patterns = [
  lockLine,
  /["']([\w.-]+:[\w.-]+):(\d[\w.+-]*)["']/,
  /\bmodule\s*=\s*"([\w.-]+:[\w.-]+)"\s*,\s*version\s*=\s*"(\d[^"]*)"/,
];
const lockfile = /(^|\/)gradle\.lockfile$/;
const catalog = /\.versions\.toml$/;

/**
 * Version bumps in Gradle files. With both whole files, `gradle.lockfile` entries and version
 * catalog libraries (a `version.ref` resolved from `[versions]`) are compared. Otherwise, and in
 * build scripts, the changed lines: `group:artifact:version=` lockfile lines, quoted
 * `"group:artifact:version"` coordinates, and catalog `module = …, version = …` entries.
 */
export function gradleUpdates(file: ChangedLines): DependencyUpdate[] {
  const parse = wholeFileParser(file.path);
  const whole = parse && blobUpdates(file, 'maven', parse);
  return whole ?? patterns.flatMap((pattern) => pairedUpdates(file, pattern, 'maven'));
}

function wholeFileParser(path: string): EntryParser | undefined {
  if (lockfile.test(path)) return (text) => lineEntries(text, lockLine);
  return catalog.test(path) ? catalogEntries : undefined;
}
