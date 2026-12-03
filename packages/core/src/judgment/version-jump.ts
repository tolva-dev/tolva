import type { UpdateType } from './land-policy.ts';

/**
 * The semver jump from one version to another. A change of the first number is major, and so is a
 * change of the second below 1.0, where semver promises nothing; missing parts read as `0`.
 */
export function versionJump(from: string, to: string): UpdateType {
  const before = partsOf(from);
  const after = partsOf(to);
  if (!before || !after) return 'unknown';
  const [major, minor, patch] = [0, 1, 2].map((index) => before[index] !== after[index]);
  if (major || (minor && before[0] === 0)) return 'major';
  if (minor) return 'minor';
  return patch ? 'patch' : 'unknown';
}

/** The largest of several jumps: major over minor over patch, and any known jump over `unknown`. */
export function largestJump(jumps: readonly UpdateType[]): UpdateType | undefined {
  return jumps.reduce<UpdateType | undefined>(
    (largest, jump) => (largest && rank[largest] >= rank[jump] ? largest : jump),
    undefined,
  );
}

const rank: Record<UpdateType, number> = { major: 3, minor: 2, patch: 1, unknown: 0 };
const version = /^v?(\d{1,9})(?:\.(\d{1,9}))?(?:\.(\d{1,9}))?/;

function partsOf(text: string): number[] | undefined {
  const match = version.exec(text.trim());
  return match ? [1, 2, 3].map((group) => Number(match[group] ?? 0)) : undefined;
}
