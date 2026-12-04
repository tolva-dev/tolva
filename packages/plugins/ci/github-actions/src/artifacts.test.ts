import type { ForgeApi } from '@tolva/core';
import { zipOf } from '@tolva/plugin/testing';
import { describe, expect, it, vi } from 'vitest';
import { githubActions } from './index.ts';

const responses: Record<string, unknown> = {
  '/actions/runs?head_sha=abc&per_page=20': {
    workflow_runs: [
      { id: 1, status: 'in_progress' },
      { id: 2, status: 'completed' },
    ],
  },
  '/actions/runs?head_sha=def&per_page=20': { workflow_runs: [{ id: 3, status: 'completed' }] },
  '/actions/runs/2/artifacts?per_page=100': {
    artifacts: [
      { id: 7, name: 'tolva-coverage', expired: false },
      { id: 8, name: 'tolva-tests', expired: true },
    ],
  },
};

function recordedApi(forge = 'github'): ForgeApi {
  return {
    forge,
    json: vi.fn(async (path: string) => {
      if (!(path in responses)) throw new Error(`GET ${path}: 404`);
      return responses[path];
    }) as ForgeApi['json'],
    bytes: vi.fn(async (path: string) => {
      if (path !== '/actions/artifacts/7/zip') throw new Error(`GET ${path}: 404`);
      return zipOf({ 'lcov.info': 'SF:a\n' });
    }),
  };
}

const read = (forge: ForgeApi | undefined, name: string) =>
  githubActions
    .artifacts?.({ sha: 'abc', remote: undefined, forge, env: {}, settings: undefined })
    .get(name);

describe('github-actions artifacts', () => {
  it('downloads the named artifact from the latest completed run of a commit', async () => {
    expect(Object.fromEntries((await read(recordedApi(), 'tolva-coverage')) ?? [])).toEqual({
      'lcov.info': 'SF:a\n',
    });
  });

  it('skips expired and missing artifacts', async () => {
    expect(await read(recordedApi(), 'tolva-tests')).toBeUndefined();
    expect(await read(recordedApi(), 'other')).toBeUndefined();
  });

  it('tells whether a run of the commit has not finished', async () => {
    const context = { remote: undefined, env: {}, settings: undefined };
    const ask = (sha: string, forge: ForgeApi | undefined) =>
      githubActions.running?.({ ...context, sha, forge });
    expect(await ask('abc', recordedApi())).toBe(true);
    expect(await ask('def', recordedApi())).toBe(false);
    expect(await ask('abc', recordedApi('gitlab'))).toBe(false);
  });

  it('reads nothing without the GitHub forge', async () => {
    const other = recordedApi('gitlab');
    expect(await read(other, 'tolva-coverage')).toBeUndefined();
    expect(await read(undefined, 'tolva-coverage')).toBeUndefined();
    expect(other.json).not.toHaveBeenCalled();
  });
});
