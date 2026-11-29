import type { Ecosystem, RepoFacts } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { repository } from './index.ts';

const essentials = { 'LICENSE.md': '', 'README.md': '' };
const toy: Ecosystem = {
  id: 'toy',
  updateEcosystems: { toypm: 'toy', toylock: 'toy', other: 'other' },
};
const signals = (files: Record<string, string>, facts: Partial<RepoFacts>) =>
  signalsOf(repository, files, facts, [toy]);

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

  it('reports ecosystems Dependabot does not cover', async () => {
    const files = {
      ...essentials,
      '.github/dependabot.yml':
        'version: 2\nupdates:\n  - package-ecosystem: toy\n    directory: /\n',
    };
    const facts = { packageManagers: ['toypm', 'other'], ci: ['github-actions', 'circleci'] };
    const found = await signals(files, facts);
    expect(found.map((s) => s.value.ecosystem).toSorted()).toEqual(['github-actions', 'other']);
    expect(found[0]?.location).toEqual({ path: '.github/dependabot.yml', startLine: 1 });
  });

  it('reports every ecosystem without a Dependabot config, and none with Renovate', async () => {
    const facts = { packageManagers: ['other'] };
    const missing = await signals(essentials, facts);
    expect(missing.map((s) => [s.value.ecosystem, s.location])).toEqual([['other', null]]);
    expect(await signals({ ...essentials, 'renovate.json': '{}' }, facts)).toEqual([]);
  });

  it("maps package managers to the ecosystems' update ecosystems, once each", async () => {
    const facts = { packageManagers: ['toypm', 'toylock', 'other', 'docker', 'unknown'] };
    const found = await signals(essentials, facts);
    expect(found.map((s) => s.value.ecosystem).toSorted()).toEqual(['docker', 'other', 'toy']);
  });

  it('treats an unreadable Dependabot config as covering nothing', async () => {
    const files = { ...essentials, '.github/dependabot.yaml': 'updates: [' };
    expect(await signals(files, { packageManagers: ['toypm'] })).toHaveLength(1);
  });
});
