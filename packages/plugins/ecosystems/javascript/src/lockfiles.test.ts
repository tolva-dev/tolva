import { describe, expect, it } from 'vitest';
import { npmPackages, pnpmPackages, yarnPackages } from './lockfiles.ts';

const pnpmLock = `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      vite:
        specifier: ^7.4.0
        version: 7.4.2

packages:

  '@babel/core@7.24.0':
    resolution: {integrity: sha512-a}

  '@babel/core@7.25.1':
    resolution: {integrity: sha512-b}

  vite@7.4.1:
    resolution: {integrity: sha512-c}

  vite@8.0.0:
    resolution: {integrity: sha512-d}

  tiny@0.1.0:
    resolution: {}

  tiny@0.2.0:
    resolution: {}

snapshots:

  vite@7.4.1(@types/node@24.0.0): {}
`;

describe('lockfile parsers', () => {
  it('reads pnpm, npm, and yarn lockfiles', () => {
    expect(pnpmPackages(pnpmLock).map((p) => `${p.name}@${p.version}`)).toEqual([
      '@babel/core@7.24.0',
      '@babel/core@7.25.1',
      'vite@7.4.1',
      'vite@8.0.0',
      'tiny@0.1.0',
      'tiny@0.2.0',
    ]);
    expect(pnpmPackages('packages:\n\n  /left-pad@1.3.0:\n    resolution: {}\n')).toEqual([
      { name: 'left-pad', version: '1.3.0' },
    ]);
    const npm = JSON.stringify({
      packages: {
        '': { version: '1.0.0' },
        'node_modules/a': { version: '1.0.0' },
        'node_modules/b/node_modules/a': { version: '1.1.0' },
      },
    });
    expect(npmPackages(npm)).toEqual([
      { name: 'a', version: '1.0.0' },
      { name: 'a', version: '1.1.0' },
    ]);
    const yarn =
      '# yarn lockfile v1\n\n"@scope/a@^1.0.0", "@scope/a@^1.1.0":\n  version "1.1.0"\n\nb@^2.0.0:\n  version "2.0.1"\n';
    expect(yarnPackages(yarn)).toEqual([
      { name: '@scope/a', version: '1.1.0' },
      { name: 'b', version: '2.0.1' },
    ]);
  });
});

describe('yarn berry lockfiles', () => {
  it('reads yarn berry entries', () => {
    const berry =
      '__metadata:\n  version: 8\n\n"@scope/a@npm:^1.0.0":\n  version: 1.2.0\n  resolution: "@scope/a@npm:1.2.0"\n';
    expect(yarnPackages(berry)).toEqual([{ name: '@scope/a', version: '1.2.0' }]);
  });

  it('names patch and alias entries by the package before their range', () => {
    const berry = [
      '__metadata:\n  version: 10\n',
      '"clipanion@patch:clipanion@npm%3A3.2.1#~/.yarn/patches/clipanion.patch":\n  version: 3.2.1\n',
      '"string-width-cjs@npm:string-width@^4.2.0":\n  version: 4.2.3\n',
    ].join('\n');
    expect(yarnPackages(berry)).toEqual([
      { name: 'clipanion', version: '3.2.1' },
      { name: 'string-width-cjs', version: '4.2.3' },
    ]);
  });
});
