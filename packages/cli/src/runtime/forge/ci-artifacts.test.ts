import { staticArtifacts, type ArtifactSource } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { ciArtifacts, firstArtifacts } from './ci-artifacts.ts';
import { actionsApi, actionsWorkflow } from './forge.fixtures.ts';
import { repositoryWithRemote } from '../git/git.fixtures.ts';

const failing: ArtifactSource = { get: async () => Promise.reject(new Error('down')) };
const config = { repo: undefined, owner: undefined, issues: [] };

describe('firstArtifacts', () => {
  it('takes each artifact from the first source that has it, skipping failures', async () => {
    const first = staticArtifacts({ 'tolva-tests': { 'a.xml': 'first' } });
    const second = staticArtifacts({
      'tolva-tests': { 'a.xml': 'second' },
      'tolva-coverage': { 'lcov.info': 'second' },
    });
    const source = firstArtifacts([failing, first, second]);
    expect(Object.fromEntries((await source.get('tolva-tests')) ?? [])).toEqual({
      'a.xml': 'first',
    });
    expect(Object.fromEntries((await source.get('tolva-coverage')) ?? [])).toEqual({
      'lcov.info': 'second',
    });
    expect(await source.get('tolva-sbom')).toBeUndefined();
  });

  it('asks the sources once per artifact', async () => {
    const get = vi.fn(async () => undefined);
    const source = firstArtifacts([{ get }]);
    await Promise.all([source.get('tolva-tests'), source.get('tolva-tests')]);
    expect(get).toHaveBeenCalledTimes(1);
  });
});

describe('ciArtifacts', () => {
  const coverage = { 'tolva-coverage': { 'lcov.info': 'SF:a\n' } };

  it('reads from the CI providers the repository uses', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': '', ...actionsWorkflow });
    const source = await ciArtifacts(
      { cwd: root, env: {}, config },
      { api: actionsApi(coverage) },
      'abc',
    );
    expect(Object.fromEntries((await source.get('tolva-coverage')) ?? [])).toEqual({
      'lcov.info': 'SF:a\n',
    });
  });

  it('reads nothing when the repository uses no CI that publishes artifacts', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': '' });
    const api = actionsApi(coverage);
    const source = await ciArtifacts({ cwd: root, env: {}, config }, { api }, 'abc');
    expect(await source.get('tolva-coverage')).toBeUndefined();
    expect(api.json).not.toHaveBeenCalled();
  });
});
