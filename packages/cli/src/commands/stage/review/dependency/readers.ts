import type { DependencyUpdateReader } from '@tolva/core';
import type { Registry } from '../../../../runtime/registry.ts';

/** The dependency update readers of the registered ecosystems, then of the CI providers. */
export function updateReaders({
  ecosystems,
  ci,
}: Pick<Registry, 'ecosystems' | 'ci'>): DependencyUpdateReader[] {
  return [...ecosystems, ...ci].flatMap((entry) => entry.dependencyUpdates ?? []);
}

/** Why a dependency pull request got no dependency review, naming what tolva can read. */
export function noUpdateReason(readers: readonly DependencyUpdateReader[]): string {
  const names = new Intl.ListFormat('en', { type: 'disjunction' }).format(
    readers.map((reader) => reader.name),
  );
  return `no ${names || 'readable dependency'} update found`;
}
