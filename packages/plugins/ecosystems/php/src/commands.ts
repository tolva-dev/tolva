import type { PackageManagerCommands } from '@tolva/plugin';

const lockOnly = ['--no-install', '--no-scripts', '--no-plugins', '--no-interaction'];

/**
 * Composer moves one package to a precise version with `composer update <name>:<version>`, which
 * Composer refuses outside the declared constraints, and syncs the lock with `update --lock`.
 * composer.json is data; `--no-scripts` skips its scripts, `--no-plugins` every plugin, the
 * repository's and the global ones, and `--no-install` leaves vendor/ alone, so no PHP runs.
 */
export const composerCommands: PackageManagerCommands = {
  packageManager: 'composer',
  tool: 'composer',
  update: ({ name, to, directory }) => [
    {
      command: 'composer',
      args: [
        'update',
        `${name}:${to}`,
        ...lockOnly,
        ...(directory ? ['--working-dir', directory] : []),
      ],
    },
  ],
  syncLockfile: () => [{ command: 'composer', args: ['update', '--lock', ...lockOnly] }],
};
