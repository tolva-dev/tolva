import type { Ecosystem, FixCommand, RepoFacts } from '@tolva/plugin';

/**
 * Commands that sync every lockfile of one ecosystem the repository has after a manifest edit:
 * none without a lockfile, undefined when a package manager in use has no such command (yarn).
 */
export function lockfileSync(
  ecosystems: readonly Ecosystem[],
  facts: RepoFacts,
  ecosystemId: string,
): FixCommand[] | undefined {
  const ecosystem = ecosystems.find((each) => each.id === ecosystemId);
  const managers = (ecosystem?.lockfiles ?? [])
    .map((spec) => spec.packageManager)
    .filter((manager) => facts.packageManagers.includes(manager));
  const syncs = managers.map((manager) =>
    ecosystem?.commands?.find((each) => each.packageManager === manager)?.syncLockfile?.(),
  );
  return syncs.every((sync) => sync !== undefined) ? syncs.flat() : undefined;
}
