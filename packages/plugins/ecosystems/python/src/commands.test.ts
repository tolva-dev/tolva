import { describe, expect, it } from 'vitest';
import { uvCommands } from './commands.ts';

describe('uv commands', () => {
  it.each([
    ['', []],
    ['services/api', ['--project', 'services/api']],
  ])('pins a package without building anything in %j', (directory, project) => {
    const update = { name: 'jinja2', from: '3.1.2', to: '3.1.6', directory };
    expect(uvCommands.update?.(update)).toEqual([
      {
        command: 'uv',
        args: ['lock', '--upgrade-package', 'jinja2==3.1.6', '--no-build', ...project],
      },
    ]);
  });

  it('syncs uv.lock keeping the other locked versions', () => {
    expect(uvCommands.syncLockfile?.()).toEqual([{ command: 'uv', args: ['lock', '--no-build'] }]);
  });
});
