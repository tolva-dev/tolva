import type { PackageManagerCommands } from '@tolva/plugin';

/**
 * Lockfile-only dedupes, syncs, and updates that skip lifecycle scripts and hooks, so no repository
 * code runs. yarn has none: both lines run the release the repository commits (`yarn-path` in
 * .yarnrc for v1, `yarnPath` for Berry), and v1 has neither `dedupe` nor a lockfile-only mode. Updates move a package to the newest version its declared ranges allow, at every
 * depth, without rewriting the ranges.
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
    syncLockfile: () => [
      {
        command: 'pnpm',
        args: ['install', '--lockfile-only', '--ignore-scripts', '--ignore-pnpmfile'],
      },
    ],
    update: ({ name, directory }) => [
      {
        command: 'pnpm',
        args: [
          ...(directory ? ['--dir', directory] : []),
          'update',
          name,
          '--recursive',
          '--lockfile-only',
          '--no-save',
          '--ignore-scripts',
          '--ignore-pnpmfile',
        ],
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
    syncLockfile: () => [
      {
        command: 'npm',
        args: ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
      },
    ],
    update: ({ name, directory }) => [
      {
        command: 'npm',
        args: [
          'update',
          name,
          ...(directory ? ['--prefix', directory] : []),
          '--package-lock-only',
          '--no-save',
          '--ignore-scripts',
          '--no-audit',
          '--no-fund',
        ],
      },
    ],
  },
];
