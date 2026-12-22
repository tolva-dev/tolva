import { describe, expect, it } from 'vitest';
import { fakeExec } from './exec.fixtures.ts';
import { codeSource } from './source.ts';

const installed = { name: '@tolva/cli', version: '1.0.0' };
const realpath = async (path: string) => path;

describe('codeSource', () => {
  it('is the installed package for a script among installed packages', async () => {
    const script = '/usr/lib/node_modules/@tolva/cli/dist/tolva.js';
    const { exec } = fakeExec({});
    expect(await codeSource({ script, installed, repositories: [], exec, realpath })).toEqual({
      kind: 'package',
      ...installed,
    });
  });

  it.each([
    ['a configured repository', ['tolva-dev/tolva'], { kind: 'checkout', root: '/src/tolva' }],
    [
      'the same one as a URL',
      ['git@github.com:Tolva-Dev/Tolva.git'],
      { kind: 'checkout', root: '/src/tolva' },
    ],
    [
      'another repository',
      ['o/r'],
      { kind: 'none', reason: '/src/tolva is not a checkout of a configured repository' },
    ],
  ])(
    'is the checkout around the script when its origin is %s',
    async (_name, repositories, expected) => {
      const { exec } = fakeExec({
        'git rev-parse --show-toplevel': '/src/tolva\n',
        'git remote get-url origin': 'https://github.com/tolva-dev/tolva.git\n',
      });
      const script = '/src/tolva/packages/cli/src/main.ts';
      expect(await codeSource({ script, installed, repositories, exec, realpath })).toEqual(
        expected,
      );
    },
  );

  it('is nothing outside a checkout', async () => {
    const { exec } = fakeExec({});
    const found = await codeSource({
      script: '/opt/t.js',
      installed,
      repositories: [],
      exec,
      realpath,
    });
    expect(found).toMatchObject({ kind: 'none' });
  });
});
