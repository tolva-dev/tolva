/** Orders versions by their numeric parts; a pre-release sorts before its release. */
export function compareVersions(a: string, b: string): number {
  const [coreA = '', preA] = splitVersion(a);
  const [coreB = '', preB] = splitVersion(b);
  return compareCores(numbers(coreA), numbers(coreB)) || comparePreReleases(preA, preB);
}

/** The lowest fixed version above `version`: the one an update needs. */
export function fixedAbove(version: string, fixed: readonly string[]): string | undefined {
  return fixed.find((candidate) => compareVersions(candidate, version) > 0);
}

/**
 * Whether `target` stays within the range a caret requirement on `version` allows: the same major,
 * or the same minor below 1.0, as npm and Cargo resolve by default.
 */
export function withinRange(version: string, target: string): boolean {
  return compatible(version) === compatible(target);
}

/** The newest of the versions. */
export function newest(versions: readonly string[]): string | undefined {
  return versions.toSorted(compareVersions).at(-1);
}

const numeric = new Intl.Collator('en', { numeric: true });

function compareCores(a: number[], b: number[]): number {
  const length = Math.max(a.length, b.length);
  const diff = Array.from({ length }, (_, index) => (a[index] ?? 0) - (b[index] ?? 0));
  return Math.sign(diff.find((value) => value !== 0) ?? 0);
}

function comparePreReleases(a: string | undefined, b: string | undefined): number {
  if (a === b) return 0;
  if (a === undefined || b === undefined) return a === undefined ? 1 : -1;
  return numeric.compare(a, b);
}

function compatible(version: string): string {
  const [major = 0, minor = 0, patch = 0] = numbers(splitVersion(version)[0] ?? '');
  if (major > 0) return `${major}`;
  return minor > 0 ? `0.${minor}` : `0.0.${patch}`;
}

function splitVersion(version: string): [string, string | undefined] {
  const [core = '', ...pre] = version.replace(/^v/, '').split('+')[0]?.split('-') ?? [];
  return [core, pre.length > 0 ? pre.join('-') : undefined];
}

function numbers(core: string): number[] {
  return core.split('.').map((part) => Number.parseInt(part, 10) || 0);
}
