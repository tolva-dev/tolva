import type { PackageManagerCommands } from '@tolva/plugin';

/**
 * Lockfile-only dedupes that skip lifecycle scripts and hooks, so no repository code runs. yarn has
 * none: v1 lacks `dedupe`, and Berry runs the release the repository commits (`yarnPath`).
 */
export const javascriptCommands: PackageManagerCommands[] = [
  {
    packageManager: 'pnpm',
    tool: 'pnpm',
    dedupe: () => [
      {
        command: 'pnpm',
        args: ['dedupe', '--lockfile-only', '--ignore-scripts', '--ignore-pnpmfile'],
      },
    ],
  },
  {
    packageManager: 'npm',
    tool: 'npm',
    dedupe: () => [
      {
        command: 'npm',
        args: ['dedupe', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
      },
    ],
  },
];
