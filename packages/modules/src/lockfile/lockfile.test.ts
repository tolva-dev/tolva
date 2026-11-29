import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { lockfile } from './index.ts';
import { cargoPackages, npmPackages, pnpmPackages, yarnPackages } from './parse.ts';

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

describe('lockfile module', () => {
  it('reports packages locked twice within one major, or one minor below 1.0', async () => {
    const signals = await signalsOf(
      lockfile,
      { 'pnpm-lock.yaml': pnpmLock },
      { packageManagers: ['pnpm'] },
    );
    expect(signals.map((s) => s.message)).toEqual(['@babel/core is locked at 7.24.0, 7.25.1']);
    expect(signals[0]?.fixable).toBe('none');
  });

  it('ignores lockfiles it cannot parse', async () => {
    expect(
      await signalsOf(lockfile, { 'package-lock.json': '{' }, { packageManagers: ['npm'] }),
    ).toEqual([]);
  });
});

describe('Cargo and yarn berry lockfiles', () => {
  it('reads Cargo.lock packages and yarn berry entries', () => {
    const cargo =
      '# auto\nversion = 4\n\n[[package]]\nname = "syn"\nversion = "2.0.1"\n\n[[package]]\nname = "syn"\nversion = "2.0.87"\nsource = "registry"\n\n[[package]]\nname = "syn"\nversion = "1.0.109"\n';
    expect(cargoPackages(cargo)).toEqual([
      { name: 'syn', version: '2.0.1' },
      { name: 'syn', version: '2.0.87' },
      { name: 'syn', version: '1.0.109' },
    ]);
    const berry =
      '__metadata:\n  version: 8\n\n"@scope/a@npm:^1.0.0":\n  version: 1.2.0\n  resolution: "@scope/a@npm:1.2.0"\n';
    expect(yarnPackages(berry)).toEqual([{ name: '@scope/a', version: '1.2.0' }]);
  });

  it('reports Cargo duplicates within one major', async () => {
    const cargo =
      '[[package]]\nname = "syn"\nversion = "2.0.1"\n\n[[package]]\nname = "syn"\nversion = "2.0.87"\n\n[[package]]\nname = "rand"\nversion = "0.8.5"\n\n[[package]]\nname = "rand"\nversion = "0.9.0"\n';
    const signals = await signalsOf(
      lockfile,
      { 'Cargo.lock': cargo },
      { packageManagers: ['cargo'] },
    );
    expect(signals.map((s) => s.message)).toEqual(['syn is locked at 2.0.1, 2.0.87']);
  });
});
