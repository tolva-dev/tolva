import { pairedUpdates, type ChangedLines, type DependencyUpdate } from '@tolva/plugin';

const patterns = [
  /^([\w.-]+:[\w.-]+):([^:=\s]+)=/,
  /["']([\w.-]+:[\w.-]+):(\d[\w.+-]*)["']/,
  /\bmodule\s*=\s*"([\w.-]+:[\w.-]+)"\s*,\s*version\s*=\s*"(\d[^"]*)"/,
];

/**
 * Version bumps in Gradle files: `group:artifact:version=` lockfile lines, quoted
 * `"group:artifact:version"` coordinates in build scripts and version catalogs, and catalog
 * `module = …, version = …` entries. A catalog `version.ref` or `[versions]` entry is not read: the
 * diff does not show which libraries refer to it.
 */
export function gradleUpdates(file: ChangedLines): DependencyUpdate[] {
  return patterns.flatMap((pattern) => pairedUpdates(file, pattern, 'maven'));
}
