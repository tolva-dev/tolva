import { planFixes, type Ecosystem, type RepoFacts, type UpdateBot } from '@tolva/core';
import { memoryFs, noFacts, signalsOf } from '@tolva/core/testing';
import { describe, expect, it } from 'vitest';
import { repository } from './index.ts';

const essentials = { 'LICENSE.md': '', 'README.md': '' };
const toy: Ecosystem = {
  id: 'toy',
  updateEcosystems: { toypm: 'toy', toylock: 'toy', other: 'other' },
};
const lister: UpdateBot = {
  id: 'lister',
  owns: () => false,
  config: {
    name: 'Lister',
    covers: async (fs) => {
      const text = await fs.read('lister.txt');
      return text === undefined ? undefined : { path: 'lister.txt', ecosystems: text.split(',') };
    },
    add: async (fs, ecosystem) => [
      { path: 'lister.txt', content: [(await fs.read('lister.txt')) ?? '', ecosystem].join(',') },
    ],
  },
};
const watcher: UpdateBot = {
  id: 'watcher',
  owns: () => false,
  config: {
    name: 'Watcher',
    covers: async (fs) => ((await fs.read('watcher.json')) === undefined ? undefined : 'all'),
  },
};
const signals = (
  files: Record<string, string>,
  facts: Partial<RepoFacts>,
  bots = [lister, watcher],
) => signalsOf(repository, files, facts, [toy], bots);

describe('repository module', () => {
  it('reports a missing license and README', async () => {
    const rules = (await signalsOf(repository, { 'main.rb': '' })).map((s) => [s.rule, s.fixable]);
    expect(rules).toEqual([
      ['repository/missing-license', 'none'],
      ['repository/missing-readme', 'agent'],
    ]);
  });

  it('accepts license and README variants', async () => {
    expect(await signalsOf(repository, { COPYING: '', 'readme.txt': '' })).toEqual([]);
  });

  it('reports ecosystems the bots’ configurations do not list', async () => {
    const files = { ...essentials, 'lister.txt': 'toy' };
    const facts = { packageManagers: ['toypm', 'other'], ci: ['github-actions', 'circleci'] };
    const found = await signals(files, facts);
    expect(found.map((s) => s.value.ecosystem).toSorted()).toEqual(['github-actions', 'other']);
    expect(found[0]?.location).toEqual({ path: 'lister.txt', startLine: 1 });
    expect(found[0]?.message).toBe('No Lister or Watcher updates for github-actions');
  });

  it('reports every ecosystem without a configuration, and none when one watches all', async () => {
    const facts = { packageManagers: ['other'] };
    const missing = await signals(essentials, facts);
    expect(missing.map((s) => [s.value.ecosystem, s.location])).toEqual([['other', null]]);
    expect(await signals({ ...essentials, 'watcher.json': '{}' }, facts)).toEqual([]);
  });

  it("maps package managers to the ecosystems' update ecosystems, once each", async () => {
    const facts = { packageManagers: ['toypm', 'toylock', 'other', 'docker', 'unknown'] };
    const found = await signals(essentials, facts);
    expect(found.map((s) => s.value.ecosystem).toSorted()).toEqual(['docker', 'other', 'toy']);
  });

  it('cannot fix coverage when no bot can add to its configuration', async () => {
    const [signal] = await signals(essentials, { packageManagers: ['other'] }, [watcher]);
    expect([signal?.message, signal?.fixable]).toEqual(['No Watcher updates for other', 'none']);
  });

  it('asks the first bot that can add an ecosystem to fix it', async () => {
    const files = { ...essentials, 'lister.txt': 'toy' };
    const found = await signals(files, { packageManagers: ['other'] });
    const fs = memoryFs(files);
    const plan = await planFixes([repository], found, { fs, facts: noFacts, bots: [lister] });
    expect(plan.edits).toEqual([{ path: 'lister.txt', content: 'toy,other' }]);
  });
});
