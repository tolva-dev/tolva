import { describe, expect, it } from 'vitest';
import type { DiffReport } from '../signals/diff.ts';
import { packageOwner } from './membership.ts';
import { changeScope, scopedToChange } from './scope.ts';

const packages = [
  { name: 'core', path: 'packages/core', dependsOn: [] },
  { name: 'cli', path: 'packages/cli', dependsOn: ['core'] },
  { name: 'web', path: 'packages/web', dependsOn: ['cli'] },
  { name: 'nested', path: 'packages/core/nested', dependsOn: [] },
  { name: 'docs', path: 'docs', dependsOn: [] },
];

describe('packageOwner', () => {
  it.each([
    { path: 'packages/core/src/a.ts', owner: 'packages/core' },
    { path: 'packages/core/nested/a.ts', owner: 'packages/core/nested' },
    { path: 'packages/core', owner: 'packages/core' },
    { path: 'packages/corex/a.ts', owner: undefined },
    { path: 'README.md', owner: undefined },
  ])('$path belongs to $owner', ({ path, owner }) => {
    expect(packageOwner(packages)(path)).toBe(owner);
  });
});

describe('changeScope', () => {
  it.each([
    {
      changed: ['packages/core/a.ts'],
      expected: { core: 'touched', cli: 'dependent', web: 'dependent' },
    },
    {
      changed: ['packages/cli/a.ts', 'docs/x.md'],
      expected: { cli: 'touched', docs: 'touched', web: 'dependent' },
    },
    {
      changed: ['packages/web/a.ts', 'packages/core/a.ts'],
      expected: { web: 'touched', core: 'touched', cli: 'dependent' },
    },
    { changed: ['README.md'], expected: {} },
  ])('reaches $expected from $changed', ({ changed, expected }) => {
    expect(Object.fromEntries(changeScope(packages, changed))).toEqual(expected);
  });
});

describe('scopedToChange', () => {
  const report = (pkgs?: typeof packages): DiffReport => ({
    base: 'b',
    aspects: [],
    modules: [],
    resolved: [],
    ...(pkgs && { packages: pkgs.map((pkg) => ({ ...pkg, aspects: [], resolved: [] })) }),
  });

  it('keeps the packages the change reaches, marked', () => {
    const scoped = scopedToChange(report(packages), ['packages/cli/a.ts']);
    expect(scoped.packages?.map((pkg) => [pkg.name, pkg.scope])).toEqual([
      ['cli', 'touched'],
      ['web', 'dependent'],
    ]);
  });

  it('leaves a report without packages as it is', () => {
    const plain = report();
    expect(scopedToChange(plain, ['a'])).toBe(plain);
  });
});
