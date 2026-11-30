import { describe, expect, it } from 'vitest';
import type { Ecosystem, Signal } from '@tolva/core';
import { memoryFs, noFacts } from '@tolva/core/testing';
import { recordedManifest } from './knip.fixtures.ts';
import { lockfileSync, unusedDependency, withoutDependency } from './index.ts';

const sync = { command: 'pnpm', args: ['install', '--lockfile-only'] };
const javascript: Ecosystem = {
  id: 'javascript',
  lockfiles: [
    { path: 'pnpm-lock.yaml', packageManager: 'pnpm' },
    { path: 'yarn.lock', packageManager: 'yarn' },
  ],
  commands: [{ packageManager: 'pnpm', tool: 'pnpm', syncLockfile: () => [sync] }],
};

const signal = {
  value: { name: 'left-pad', field: 'dependencies', manifest: 'package.json' },
} as unknown as Signal;

describe('unused dependency fix', () => {
  it('removes the package from the manifest, then syncs the lockfile', async () => {
    const fs = memoryFs({ 'package.json': recordedManifest });
    const facts = { ...noFacts, packageManagers: ['pnpm'] };
    const steps = await unusedDependency.fix?.(signal, { fs, facts, ecosystems: [javascript] });
    const edited = JSON.parse(recordedManifest) as { dependencies: object };
    edited.dependencies = { zod: '4.0.0' };
    expect(steps).toEqual([
      { path: 'package.json', content: `${JSON.stringify(edited, null, 2)}\n` },
      sync,
    ]);
  });

  it('does nothing when the package manager cannot sync its lockfile', async () => {
    const fs = memoryFs({ 'package.json': recordedManifest });
    const facts = { ...noFacts, packageManagers: ['yarn'] };
    expect(await unusedDependency.fix?.(signal, { fs, facts, ecosystems: [javascript] })).toEqual(
      [],
    );
  });
});

describe('lockfileSync', () => {
  it.each([
    [[], []],
    [['pnpm'], [sync]],
    [['pnpm', 'yarn'], undefined],
  ])('for package managers %o is %o', (packageManagers, expected) => {
    expect(lockfileSync([javascript], { ...noFacts, packageManagers }, 'javascript')).toEqual(
      expected,
    );
  });
});

describe('withoutDependency', () => {
  it('keeps key order, indentation, and the final newline', () => {
    const text =
      '{\n\t"b": 1,\n\t"dependencies": {\n\t\t"x": "1",\n\t\t"y": "2"\n\t},\n\t"a": 2\n}\n';
    expect(withoutDependency(text, 'dependencies', 'x')).toBe(
      '{\n\t"b": 1,\n\t"dependencies": {\n\t\t"y": "2"\n\t},\n\t"a": 2\n}\n',
    );
  });

  it.each([
    ['{"dependencies":{}}', 'dependencies'],
    ['{"name":"a"}', 'devDependencies'],
  ])('is undefined when %s does not list the package in %s', (text, field) => {
    expect(withoutDependency(text, field, 'x')).toBeUndefined();
  });
});
