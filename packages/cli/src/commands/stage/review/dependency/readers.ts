import type { DependencyUpdateReader } from '@tolva/core';
import type { Registry } from '../../../../runtime/registry.ts';

/** The dependency update readers of the registered ecosystems, then of the CI providers. */
export function updateReaders({
  ecosystems,
  ci,
}: Pick<Registry, 'ecosystems' | 'ci'>): DependencyUpdateReader[] {
  return [...ecosystems, ...ci].flatMap((entry) => entry.dependencyUpdates ?? []);
}

/** Why a dependency pull request got no dependency review. */
export const noUpdateReason = 'no supported dependency update found';

/** What tolva can read, for the check run's details when no update was found. */
export function noUpdateDetail(readers: readonly DependencyUpdateReader[]): string {
  const names = new Intl.ListFormat('en', { type: 'conjunction' }).format(
    readers.map((reader) => reader.name),
  );
  return names ? `tolva reads ${names} updates.` : 'No dependency update reader is registered.';
}
