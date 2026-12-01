import { describe, expect, it } from 'vitest';
import type { Signal } from '@tolva/core';
import { memoryFs, noFacts } from '@tolva/core/testing';
import { sync, toyLanguage } from './unused.fixtures.ts';
import { lockfileSync, unusedDependency } from './index.ts';

const toy = toyLanguage();
const signal = (manifest: string) =>
  ({ value: { name: 'left-pad', field: 'dependencies', manifest } }) as unknown as Signal;
const fix = (packageManagers: string[], manifest = 'pkg/toy.json') =>
  unusedDependency.fix?.(signal(manifest), {
    fs: memoryFs({ 'pkg/toy.json': 'zod\nleft-pad\n', 'pkg/other.json': 'left-pad\n' }),
    facts: { ...noFacts, packageManagers },
    ecosystems: [toy],
  });

describe('unused dependency fix', () => {
  it('removes the package with the ecosystem that edits the manifest, then syncs the lockfile', async () => {
    expect(await fix(['toy'])).toEqual([{ path: 'pkg/toy.json', content: 'zod\n' }, sync]);
  });

  it('does nothing when the package manager cannot sync its lockfile', async () => {
    expect(await fix(['other'])).toEqual([]);
  });

  it('does nothing for a manifest no ecosystem edits', async () => {
    expect(await fix(['toy'], 'pkg/other.json')).toEqual([]);
  });
});

describe('lockfileSync', () => {
  it.each([
    [[], []],
    [['toy'], [sync]],
    [['toy', 'other'], undefined],
  ])('for package managers %o is %o', (packageManagers, expected) => {
    expect(lockfileSync([toy], { ...noFacts, packageManagers }, 'toy')).toEqual(expected);
  });
});
