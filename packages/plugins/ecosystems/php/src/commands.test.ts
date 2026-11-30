import { describe, expect, it } from 'vitest';
import { composerCommands } from './commands.ts';

const lockOnly = ['--no-install', '--no-scripts', '--no-plugins', '--no-interaction'];

describe('composer commands', () => {
  it.each([
    ['', []],
    ['app', ['--working-dir', 'app']],
  ])('pins a package without scripts or plugins in %j', (directory, workingDir) => {
    const update = { name: 'guzzlehttp/psr7', from: '2.4.4', to: '2.4.5', directory };
    expect(composerCommands.update?.(update)).toEqual([
      {
        command: 'composer',
        args: ['update', 'guzzlehttp/psr7:2.4.5', ...lockOnly, ...workingDir],
      },
    ]);
  });

  it('syncs composer.lock without installing', () => {
    expect(composerCommands.syncLockfile?.()).toEqual([
      { command: 'composer', args: ['update', '--lock', ...lockOnly] },
    ]);
  });
});
