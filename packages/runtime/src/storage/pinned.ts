import { relative, sep } from 'node:path';
import type { Module } from '@tolva/core';
import type { Entry } from './entries.ts';

/** The versions of each tool the modules pin, by tool name. */
export type PinnedTools = ReadonlyMap<string, ReadonlySet<string>>;

/** Every version the modules and their providers require of each tool. */
export function pinnedTools(modules: readonly Module[]): PinnedTools {
  const tools = modules.flatMap((module) =>
    [module, ...module.providers].flatMap((owner) => owner.requires?.tools ?? []),
  );
  return tools.reduce((pinned, { name, version }) => {
    const versions = pinned.get(name) ?? new Set<string>();
    return pinned.set(name, versions.add(version));
  }, new Map<string, Set<string>>());
}

/**
 * Pure: tool cache entries (`<name>/<version>/<key>.json` under `root`) of a version older than
 * every one the modules pin, such as an engine release since replaced. Tools no module names and
 * newer versions, which a newer tolva on the same machine may run, are kept.
 */
export function unpinnedEntries(entries: readonly Entry[], root: string, pinned: PinnedTools) {
  return entries.filter((entry) => {
    const [name = '', version = ''] = relative(root, entry.path).split(sep);
    const versions = [...(pinned.get(name) ?? [])];
    return versions.length > 0 && versions.every((each) => compareVersions(version, each) < 0);
  });
}

/** Orders versions by their numeric parts, `0.9.0` before `0.12.0`. */
export function compareVersions(left: string, right: string): number {
  const parts = (version: string) => version.split(/\D+/).filter(Boolean).map(Number);
  const [a, b] = [parts(left), parts(right)];
  const at = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i);
  return at.map((i) => (a[i] ?? 0) - (b[i] ?? 0)).find((difference) => difference !== 0) ?? 0;
}
