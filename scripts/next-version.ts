import { readFileSync } from 'node:fs';

const bumps = ['patch', 'minor', 'major'] as const;
export type Bump = (typeof bumps)[number];

/** The next semantic version after `current` for a bump. */
export function nextVersion(current: string, bump: Bump): string {
  const [major = 0, minor = 0, patch = 0] = current.split('.').map(Number);
  return {
    patch: [major, minor, patch + 1],
    minor: [major, minor + 1, 0],
    major: [major + 1, 0, 0],
  }[bump].join('.');
}

if (import.meta.main) {
  const bump = process.argv[2] as Bump;
  if (!bumps.includes(bump)) throw new Error(`bump must be one of ${bumps.join(', ')}`);
  const { version } = JSON.parse(readFileSync('packages/cli/package.json', 'utf8')) as {
    version: string;
  };
  process.stdout.write(`version=${nextVersion(version, bump)}\n`);
}
