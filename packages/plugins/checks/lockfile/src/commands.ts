import type { Ecosystem, FixCommand, PackageManagerCommands } from '@tolva/core';

/** The commands of the package manager that writes the lockfile at `path`. */
export function commandsFor(
  ecosystems: readonly Ecosystem[],
  path: string,
): PackageManagerCommands | undefined {
  const spec = ecosystems
    .flatMap((each) => each.lockfiles ?? [])
    .find((each) => each.path === path);
  return spec && commandsOf(ecosystems, spec.packageManager);
}

/** The commands of one package manager. */
function commandsOf(
  ecosystems: readonly Ecosystem[],
  packageManager: string,
): PackageManagerCommands | undefined {
  return ecosystems
    .flatMap((each) => each.commands ?? [])
    .find((each) => each.packageManager === packageManager);
}

/** The package manager's lockfile sync, which runs at the root: none for a nested lockfile. */
export function rootSync(
  ecosystems: readonly Ecosystem[],
  packageManager: string,
  path: string,
): FixCommand[] | undefined {
  return path.includes('/') ? undefined : commandsOf(ecosystems, packageManager)?.syncLockfile?.();
}
