import { planFixes, type Ecosystem } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { memoryFs, noFacts, signalsOf } from '@tolva/core/testing';
import { lockfile } from './index.ts';

const toy: Ecosystem = {
  id: 'toy',
  markers: [{ file: 'toy.json', fact: 'languages', value: 'toy' }],
  lockfiles: [
    {
      path: 'toy.lock',
      packageManager: 'toypm',
      parse: (text) =>
        text
          .split('\n')
          .filter(Boolean)
          .map((name) => ({ name, version: '1.0.0' })),
      expected: async (fs) => ((await fs.read('toy.json')) ? ['toy.lock'] : []),
      unlocked: async (text, fs) => {
        const declared = ((await fs.read('toy.json')) ?? '').split(',').filter(Boolean);
        return declared.filter((name) => !text.split('\n').includes(name));
      },
    },
    { path: 'sub/toy.lock', packageManager: 'toypm', expected: async () => ['sub/toy.lock'] },
  ],
};
const withSync: Ecosystem = {
  ...toy,
  commands: [
    {
      packageManager: 'toypm',
      tool: 'toypm',
      syncLockfile: () => [{ command: 'toypm', args: ['lock'] }],
    },
  ],
};
const facts = { languages: ['toy'] };

describe('lockfile freshness', () => {
  it('reports lockfiles the manifests call for that are absent', async () => {
    const signals = await signalsOf(lockfile, { 'toy.json': 'a' }, facts, [toy]);
    expect(signals.map((s) => [s.rule, s.location?.path, s.fixable])).toEqual([
      ['lockfile/missing', 'sub/toy.lock', 'none'],
      ['lockfile/missing', 'toy.lock', 'none'],
    ]);
  });

  it('reports declared dependencies the lockfile does not lock', async () => {
    const files = { 'toy.json': 'a,b,c', 'toy.lock': 'a\n', 'sub/toy.lock': '' };
    const signals = await signalsOf(lockfile, files, facts, [toy]);
    expect(signals.map((s) => s.message)).toEqual([
      'toy.lock does not lock b, c, which the manifests declare',
    ]);
  });

  it('syncs a root lockfile with the package manager, not a nested one', async () => {
    const files = { 'toy.json': 'a' };
    const signals = await signalsOf(lockfile, files, facts, [withSync]);
    expect(signals.map((s) => s.fixable)).toEqual(['none', 'deterministic']);
    const context = { fs: memoryFs(files), facts: noFacts, ecosystems: [withSync] };
    const plan = await planFixes([lockfile], signals, context);
    expect(plan.commands.map((c) => [c.command, ...c.args])).toEqual([['toypm', 'lock']]);
  });

  it('applies to a detected ecosystem that expects lockfiles', () => {
    expect(lockfile.appliesTo({ ...noFacts, ...facts }, [toy])).toBe(true);
    expect(lockfile.appliesTo(noFacts, [toy])).toBe(false);
  });
});
