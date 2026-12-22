import { lockfile } from '@tolva/plugin-checks-lockfile';
import { manifest } from '@tolva/plugin-checks-manifest';
import { repository } from '@tolva/plugin-checks-repository';
import { describe, expect, it } from 'vitest';
import { builtinSignals } from './ecosystems.fixtures.ts';

const pnpmLock = [
  "lockfileVersion: '9.0'",
  '',
  'packages:',
  '',
  "  '@babel/core@7.24.0':",
  '    resolution: {integrity: sha512-a}',
  '',
  "  '@babel/core@7.25.1':",
  '    resolution: {integrity: sha512-b}',
  '',
  '  vite@7.4.1:',
  '    resolution: {integrity: sha512-c}',
  '',
  '  vite@8.0.0:',
  '    resolution: {integrity: sha512-d}',
  '',
].join('\n');

describe('lockfile module over the built-in ecosystems', () => {
  it('reports pnpm packages locked twice within one major', async () => {
    const signals = await builtinSignals(
      lockfile,
      { 'pnpm-lock.yaml': pnpmLock },
      { packageManagers: ['pnpm'] },
    );
    expect(signals.map((s) => s.message)).toEqual(['@babel/core is locked at 7.24.0, 7.25.1']);
  });

  it('ignores lockfiles it cannot parse', async () => {
    const files = { 'package-lock.json': '{' };
    expect(await builtinSignals(lockfile, files, { packageManagers: ['npm'] })).toEqual([]);
  });

  it('reports Cargo duplicates within one major', async () => {
    const cargo =
      '[[package]]\nname = "syn"\nversion = "2.0.1"\n\n[[package]]\nname = "syn"\nversion = "2.0.87"\n\n[[package]]\nname = "rand"\nversion = "0.8.5"\n\n[[package]]\nname = "rand"\nversion = "0.9.0"\n';
    const signals = await builtinSignals(
      lockfile,
      { 'Cargo.lock': cargo },
      { packageManagers: ['cargo'] },
    );
    expect(signals.map((s) => s.message)).toEqual(['syn is locked at 2.0.1, 2.0.87']);
  });
});

describe('manifest module over the built-in ecosystems', () => {
  const pkg = (fields: object) => JSON.stringify({ name: 'a', license: 'MIT', ...fields });

  it('reports languages without a linter configuration', async () => {
    const files = {
      'package.json': pkg({ scripts: { test: 'vitest' } }),
      'pyproject.toml': '[tool.ruff]\nline-length = 100\n',
    };
    const signals = await builtinSignals(manifest, files, {
      languages: ['javascript', 'typescript', 'ruby', 'python', 'rust'],
    });
    expect(signals.map((s) => s.value.language).toSorted()).toEqual(['javascript', 'ruby']);
    const linted = { ...files, '.rubocop.yml': '', 'biome.json': '{}' };
    expect(await builtinSignals(manifest, linted, { languages: ['javascript', 'ruby'] })).toEqual(
      [],
    );
  });

  it('accepts ESLint settings in package.json and Go linters anywhere', async () => {
    const files = {
      'package.json': pkg({ scripts: { test: 'vitest' }, eslintConfig: {} }),
      'svc/.golangci.yml': '',
    };
    expect(await builtinSignals(manifest, files, { languages: ['typescript', 'go'] })).toEqual([]);
  });
});

describe('repository module over the built-in ecosystems', () => {
  const essentials = { 'LICENSE.md': '', 'README.md': '' };

  it('reports ecosystems Dependabot does not cover', async () => {
    const files = {
      ...essentials,
      '.github/dependabot.yml':
        'version: 2\nupdates:\n  - package-ecosystem: npm\n    directory: /\n',
    };
    const facts = { packageManagers: ['pnpm', 'bundler'], ci: ['github-actions', 'circleci'] };
    const found = await builtinSignals(repository, files, facts);
    expect(found.map((s) => s.value.ecosystem)).toEqual(['bundler', 'github-actions']);
  });

  it('maps every detected package manager to its Dependabot ecosystem', async () => {
    const facts = {
      packageManagers: ['gomod', 'maven', 'composer', 'pip', 'poetry', 'uv', 'nuget', 'docker'],
    };
    const found = await builtinSignals(repository, essentials, facts);
    expect(found.map((s) => s.value.ecosystem).toSorted()).toEqual([
      'composer',
      'docker',
      'gomod',
      'maven',
      'nuget',
      'pip',
      'uv',
    ]);
    expect(await builtinSignals(repository, essentials, { packageManagers: ['cargo'] })).toEqual([
      expect.objectContaining({ value: { ecosystem: 'cargo' } }),
    ]);
  });
});
