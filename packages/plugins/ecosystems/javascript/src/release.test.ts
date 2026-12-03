import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/plugin/testing';
import { javascriptRelease, packageVersion, tarballOf, withPackageVersion } from './release.ts';

const text = '{\n  "name": "@o/pkg",\n  "version": "1.2.3",\n  "engines": { "node": ">=24" }\n}\n';
const facts = { packageManagers: ['pnpm'] } as never;
const smoke = javascriptRelease.pack?.[0];

describe('package.json version', () => {
  it('reads and replaces only the top-level version', () => {
    expect(packageVersion(text)).toBe('1.2.3');
    expect(withPackageVersion(text, '1.3.0')).toBe(text.replace('1.2.3', '1.3.0'));
  });

  it('has none to bump without a version or valid JSON', () => {
    expect(withPackageVersion('{ "name": "x" }', '1.0.0')).toBeUndefined();
    expect(packageVersion('{')).toBeUndefined();
  });
});

describe('npm pack smoke', () => {
  it('packs with the package manager, installs without scripts, and imports the package', async () => {
    const fs = memoryFs({ 'package.json': text.replace('"engines"', '"main": "a.js", "x"') });
    expect(await smoke?.applies(facts, fs)).toBe(true);
    expect(await smoke?.steps('/tmp/s', fs, facts)).toEqual([
      { cwd: 'root', command: 'pnpm', args: ['pack', '--pack-destination', '/tmp/s'] },
      {
        cwd: 'scratch',
        command: 'npm',
        args: [
          'install',
          '--ignore-scripts',
          '--no-audit',
          '--no-fund',
          '--no-package-lock',
          './o-pkg-1.2.3.tgz',
        ],
      },
      {
        cwd: 'scratch',
        command: 'node',
        args: ['--input-type=module', '-e', 'await import("@o/pkg");'],
      },
    ]);
  });

  it.each([
    ['a private package', { name: 'a', version: '1.0.0', main: 'a.js', private: true }],
    ['a package without an entry point', { name: 'a', version: '1.0.0' }],
    ['an invalid name', { name: 'A"; x', version: '1.0.0', main: 'a.js' }],
  ])('skips %s', async (_, manifest) => {
    const fs = memoryFs({ 'package.json': JSON.stringify(manifest) });
    expect(await smoke?.applies(facts, fs)).toBe(false);
  });

  it('names tarballs as npm does', () => {
    expect([tarballOf('a', '1.0.0'), tarballOf('@s/a', '2.0.0')]).toEqual([
      'a-1.0.0.tgz',
      's-a-2.0.0.tgz',
    ]);
  });
});
