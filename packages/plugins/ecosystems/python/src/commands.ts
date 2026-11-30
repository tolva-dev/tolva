import type { PackageManagerCommands } from '@tolva/plugin';

/**
 * uv pins one package with `uv lock --upgrade-package` and syncs with `uv lock`, which keeps every
 * other locked version. `--no-build` stops uv from building source distributions, the project's
 * own included, so no build backend or setup.py runs; a lock that needs a build fails instead.
 *
 * Poetry has none: `poetry update` cannot pin a version, `poetry lock` keeps locked versions only
 * from 2.0 on (1.x needs `--no-update`, which 2.0 removed), and resolving path dependencies runs
 * their build backend with no flag to stop it.
 */
export const uvCommands: PackageManagerCommands = {
  packageManager: 'uv',
  tool: 'uv',
  update: ({ name, to, directory }) => [
    {
      command: 'uv',
      args: [
        'lock',
        '--upgrade-package',
        `${name}==${to}`,
        '--no-build',
        ...(directory ? ['--project', directory] : []),
      ],
    },
  ],
  syncLockfile: () => [{ command: 'uv', args: ['lock', '--no-build'] }],
};
