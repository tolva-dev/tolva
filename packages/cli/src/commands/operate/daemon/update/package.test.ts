import { describe, expect, it } from 'vitest';
import type { ReleaseHistorySource } from '@tolva/core';
import { fakeExec } from './exec.fixtures.ts';
import { packageUpdate } from './package.ts';

const registry = (install?: ReleaseHistorySource['install']): ReleaseHistorySource => ({
  registry: install ? 'packages' : 'other',
  packageManagers: [],
  url: () => 'https://example.test',
  read: () => ({ dates: {} }),
  ...(install && { install }),
});

const installer = registry((name, version) => ['pm', 'add', `${name}@${version}`]);
const installed = { name: '@tolva/cli', version: '0.9.0' };

describe('packageUpdate', () => {
  it('installs the later release a registry that can install names', async () => {
    const { exec, calls } = fakeExec({ 'pm add @tolva/cli@0.10.0': '' });
    const lookup = async (source: ReleaseHistorySource) =>
      source === installer ? { latest: '0.10.0', dates: {} } : { latest: '9.0.0', dates: {} };
    const find = packageUpdate(installed, {
      registries: [registry(), installer],
      lookup,
      exec,
      home: '/h',
    });
    const update = await find();
    if (typeof update !== 'object') throw new Error('no update');
    expect(update).toMatchObject({ from: '0.9.0', to: '0.10.0' });
    await update.apply();
    expect(calls).toEqual(['pm add @tolva/cli@0.10.0']);
  });

  it.each([
    ['the same release', { latest: '0.9.0', dates: {} }],
    ['an older one', { latest: '0.8.1', dates: {} }],
    ['no answer', undefined],
  ])('finds nothing for %s', async (_name, releases) => {
    const { exec } = fakeExec({});
    const find = packageUpdate(installed, {
      registries: [installer],
      lookup: async () => releases,
      exec,
      home: '/h',
    });
    expect(await find()).toBeUndefined();
  });
});
