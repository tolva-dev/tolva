import { describe, expect, it } from 'vitest';
import { cargoCommands } from './commands.ts';

describe('cargo commands', () => {
  it.each([
    [['2.0.1', '2.0.87'], [['syn@2.0.1', '2.0.87']]],
    [['1.10.0', '1.9.2'], [['syn@1.9.2', '1.10.0']]],
    [
      ['0.4.1', '0.4.10', '0.4.3'],
      [
        ['syn@0.4.3', '0.4.10'],
        ['syn@0.4.1', '0.4.10'],
      ],
    ],
  ])('moves %o to the newest version', (versions, moves) => {
    const commands = cargoCommands.dedupe?.({ name: 'syn', versions }) ?? [];
    expect(commands).toEqual(
      moves.map(([from = '', to = '']) => ({
        command: 'cargo',
        args: ['update', '--package', from, '--precise', to],
      })),
    );
  });

  it.each([
    ['', []],
    ['crates/core', ['--manifest-path', 'crates/core/Cargo.toml']],
  ])('updates a crate to a precise version in %j', (directory, manifest) => {
    const update = { name: 'smallvec', from: '1.6.0', to: '1.6.1', directory };
    expect(cargoCommands.update?.(update)).toEqual([
      {
        command: 'cargo',
        args: ['update', '--package', 'smallvec@1.6.0', '--precise', '1.6.1', ...manifest],
      },
    ]);
  });

  it('syncs the lockfile by re-resolving the workspace members only', () => {
    expect(cargoCommands.syncLockfile?.()).toEqual([
      { command: 'cargo', args: ['update', '--workspace'] },
    ]);
  });
});
