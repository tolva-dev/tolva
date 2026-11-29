import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { repository } from './index.ts';

const essentials = { 'LICENSE.md': '', 'README.md': '' };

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
        'version: 2\nupdates:\n  - package-ecosystem: npm\n    directory: /\n',
    };
    const facts = { packageManagers: ['pnpm', 'bundler'], ci: ['github-actions', 'circleci'] };
    const found = await signalsOf(repository, files, facts);
    expect(found.map((s) => s.value.ecosystem)).toEqual(['bundler', 'github-actions']);
    expect(found[0]?.location).toEqual({ path: '.github/dependabot.yml', startLine: 1 });
  });

  it('reports every ecosystem without a Dependabot config, and none with Renovate', async () => {
    const facts = { packageManagers: ['cargo'] };
    const missing = await signalsOf(repository, essentials, facts);
    expect(missing.map((s) => [s.value.ecosystem, s.location])).toEqual([['cargo', null]]);
    expect(await signalsOf(repository, { ...essentials, 'renovate.json': '{}' }, facts)).toEqual(
      [],
    );
  });

  it('maps every detected package manager to its Dependabot ecosystem', async () => {
    const facts = {
      packageManagers: ['gomod', 'maven', 'composer', 'pip', 'poetry', 'uv', 'nuget', 'docker'],
    };
    const found = await signalsOf(repository, essentials, facts);
    expect(found.map((s) => s.value.ecosystem).toSorted()).toEqual([
      'composer',
      'docker',
      'gomod',
      'maven',
      'nuget',
      'pip',
      'uv',
    ]);
  });

  it('treats an unreadable Dependabot config as covering nothing', async () => {
    const files = { ...essentials, '.github/dependabot.yaml': 'updates: [' };
    expect(await signalsOf(repository, files, { packageManagers: ['npm'] })).toHaveLength(1);
  });
});
