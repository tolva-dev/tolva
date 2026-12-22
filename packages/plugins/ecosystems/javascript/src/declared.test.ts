import { describe, expect, it } from 'vitest';
import { npmDeclared, pnpmDeclared } from './declared.ts';
import { npmReleaseHistory } from './release-history.ts';

const pnpmLock = `lockfileVersion: '9.0'

importers:

  .:
    devDependencies:
      '@types/node':
        specifier: ^24.0.0
        version: 24.0.1
      vitest:
        specifier: 5.1.2
        version: 5.1.2(@types/node@24.0.1)
    dependenciesMeta:
      esbuild:
        injected: true

  packages/cli:
    dependencies:
      '@tolva/core':
        specifier: workspace:*
        version: link:../core
      vitest:
        specifier: 5.1.2
        version: 5.1.2(@types/node@24.0.1)

packages:

  vitest@5.1.2:
    resolution: {integrity: sha512-a}
`;

const npmLock = JSON.stringify({
  lockfileVersion: 3,
  packages: {
    '': { name: 'root', dependencies: { a: '^1.0.0', ws: '*' }, devDependencies: { b: '^2' } },
    'packages/ws': { name: 'ws', dependencies: { a: '^2.0.0' } },
    'node_modules/a': { version: '1.2.0' },
    'node_modules/b': { version: '2.0.1' },
    'node_modules/ws': { resolved: 'packages/ws', link: true },
    'packages/ws/node_modules/a': { version: '2.1.0' },
    'node_modules/c': { version: '3.0.0' },
  },
});

describe('declared packages', () => {
  it('reads the importers of a pnpm-lock.yaml', () => {
    expect(pnpmDeclared(pnpmLock)).toEqual({
      direct: [
        { name: '@types/node', version: '24.0.1' },
        { name: 'vitest', version: '5.1.2' },
      ],
      workspace: ['@tolva/core'],
    });
  });

  it('reads the root and workspace entries of a package-lock.json', () => {
    expect(npmDeclared(npmLock)).toEqual({
      direct: [
        { name: 'a', version: '1.2.0' },
        { name: 'a', version: '2.1.0' },
        { name: 'b', version: '2.0.1' },
      ],
      workspace: ['ws'],
    });
  });
});

describe('npm release history', () => {
  it('reads release times by version and the latest dist-tag', () => {
    const body = {
      'dist-tags': { latest: '2.0.0', next: '3.0.0-rc.1' },
      time: { created: '2020-01-01T00:00:00Z', modified: 'x', '1.0.0': '2020-01-02T00:00:00Z' },
    };
    expect(npmReleaseHistory.read(body)).toEqual({
      latest: '2.0.0',
      dates: { '1.0.0': '2020-01-02T00:00:00Z' },
    });
    expect(npmReleaseHistory.url('@scope/a')).toBe('https://registry.npmjs.org/@scope%2Fa');
    expect(() => npmReleaseHistory.read({})).toThrow('no time');
  });

  it('installs one version of a package for the user', () => {
    expect(npmReleaseHistory.install?.('@tolva/cli', '1.2.0')).toEqual([
      'npm',
      'install',
      '--global',
      '@tolva/cli@1.2.0',
    ]);
  });
});
