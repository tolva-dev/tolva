import type { Ecosystem, FixCommand, PackageManagerCommands } from '@tolva/plugin';
import type { Vulnerability } from './osv.ts';
import { fixedAbove, newest, withinRange } from './versions.ts';

/** How a vulnerability is resolved: the version to update to, when one is within range. */
export interface Remedy {
  /** The lowest version that fixes it, if any. */
  fixedIn?: string;
  /** The version a deterministic update moves the package to, covering every in-range fix. */
  updateTo?: string;
}

/** Remedies keyed like the vulnerabilities; one package shares its update across advisories. */
export function remediesOf(vulnerabilities: readonly Vulnerability[]): Remedy[] {
  const inRange = vulnerabilities.map(inRangeFix);
  return vulnerabilities.map((each, index) => {
    const fixedIn = fixedAbove(each.version, each.fixed);
    const shared = vulnerabilities
      .map((other, at) => (samePackage(each, other) ? inRange[at] : undefined))
      .filter((fix) => fix !== undefined);
    const updateTo = inRange[index] && newest(shared);
    return { ...(fixedIn && { fixedIn }), ...(updateTo && { updateTo }) };
  });
}

function inRangeFix(vulnerability: Vulnerability): string | undefined {
  const fix = fixedAbove(vulnerability.version, vulnerability.fixed);
  return fix !== undefined && withinRange(vulnerability.version, fix) ? fix : undefined;
}

/** The update commands that move `name@from` to `to` in the lockfile at `path`. */
export function updateCommands(
  ecosystems: readonly Ecosystem[],
  path: string,
  update: { name: string; from: string; to: string },
): FixCommand[] {
  const commands = commandsFor(ecosystems, path);
  const directory = path.split('/').slice(0, -1).join('/');
  return commands?.update?.({ ...update, directory }) ?? [];
}

/**
 * The commands of the package manager behind the file at `path`, matched by file name: a lockfile,
 * or a manifest whose marker names the package manager (`go.mod`, which OSV-Scanner reads for Go).
 */
function commandsFor(
  ecosystems: readonly Ecosystem[],
  path: string,
): PackageManagerCommands | undefined {
  const manager = managerOf(ecosystems, path.split('/').at(-1) ?? '');
  return ecosystems
    .flatMap((each) => each.commands ?? [])
    .find((each) => each.packageManager === manager);
}

function managerOf(ecosystems: readonly Ecosystem[], name: string): string | undefined {
  const named = (file: string) => file.split('/').at(-1) === name;
  const lockfile = ecosystems
    .flatMap((each) => each.lockfiles ?? [])
    .find((each) => named(each.path));
  const marker = ecosystems
    .flatMap((each) => each.markers ?? [])
    .find((each) => each.fact === 'packageManagers' && 'file' in each && named(each.file));
  return lockfile?.packageManager ?? marker?.value;
}

function samePackage(a: Vulnerability, b: Vulnerability): boolean {
  return (
    a.lockfile === b.lockfile &&
    a.ecosystem === b.ecosystem &&
    a.name === b.name &&
    a.version === b.version
  );
}
