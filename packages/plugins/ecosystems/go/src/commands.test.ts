import { describe, expect, it } from 'vitest';
import { goCommands } from './commands.ts';

describe('go commands', () => {
  it.each([
    ['', '0.17.0', [], 'v0.17.0'],
    ['tools', 'v0.17.0', ['-C', 'tools'], 'v0.17.0'],
  ])('pins a module and tidies in %j', (directory, to, chdir, version) => {
    const update = { name: 'golang.org/x/net', from: '0.7.0', to, directory };
    expect(goCommands.update?.(update)).toEqual([
      { command: 'go', args: [...chdir, 'get', `golang.org/x/net@${version}`] },
      { command: 'go', args: [...chdir, 'mod', 'tidy'] },
    ]);
  });

  it.each(['stdlib', 'toolchain'])('leaves %s to a report', (name) => {
    expect(goCommands.update?.({ name, from: '1.22.1', to: '1.22.5', directory: '' })).toEqual([]);
  });

  it('syncs go.sum by tidying the module', () => {
    expect(goCommands.syncLockfile?.()).toEqual([{ command: 'go', args: ['mod', 'tidy'] }]);
  });
});
