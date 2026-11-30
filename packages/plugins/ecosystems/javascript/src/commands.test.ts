import { describe, expect, it } from 'vitest';
import { javascriptCommands } from './commands.ts';

const commandsOf = (packageManager: string) =>
  javascriptCommands.find((commands) => commands.packageManager === packageManager);
const dedupeOf = (packageManager: string) =>
  commandsOf(packageManager)?.dedupe?.({ name: 'a', versions: ['1.0.0', '1.1.0'] });

describe('javascript commands', () => {
  it.each([
    ['pnpm', ['dedupe', '--lockfile-only', '--ignore-scripts', '--ignore-pnpmfile']],
    ['npm', ['dedupe', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund']],
  ])('dedupes the whole %s lockfile without running scripts', (packageManager, args) => {
    expect(dedupeOf(packageManager)).toEqual([{ command: packageManager, args }]);
  });

  it('leaves yarn duplicates to a report', () => {
    expect(dedupeOf('yarn')).toBeUndefined();
  });

  it.each([
    [
      'pnpm',
      '',
      [
        'update',
        'lodash',
        '--recursive',
        '--lockfile-only',
        '--no-save',
        '--ignore-scripts',
        '--ignore-pnpmfile',
      ],
    ],
    [
      'pnpm',
      'web',
      [
        '--dir',
        'web',
        'update',
        'lodash',
        '--recursive',
        '--lockfile-only',
        '--no-save',
        '--ignore-scripts',
        '--ignore-pnpmfile',
      ],
    ],
    [
      'npm',
      'web',
      [
        'update',
        'lodash',
        '--prefix',
        'web',
        '--package-lock-only',
        '--no-save',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
      ],
    ],
  ])(
    'updates a %s lockfile in %j within the declared ranges',
    (packageManager, directory, args) => {
      const update = { name: 'lodash', from: '4.17.20', to: '4.17.21', directory };
      expect(commandsOf(packageManager)?.update?.(update)).toEqual([
        { command: packageManager, args },
      ]);
    },
  );

  it.each([
    ['pnpm', ['install', '--lockfile-only', '--ignore-scripts', '--ignore-pnpmfile']],
    ['npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund']],
  ])('syncs the %s lockfile with edited manifests without running scripts', (manager, args) => {
    const sync = javascriptCommands.find((c) => c.packageManager === manager)?.syncLockfile?.();
    expect(sync).toEqual([{ command: manager, args }]);
  });
});
