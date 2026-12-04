import type { ForgeApi } from '@tolva/core';
import { zipOf } from '@tolva/plugin/testing';
import { describe, expect, it, vi } from 'vitest';
import { gitlabCi } from './index.ts';

const sha = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';

/** Recorded GitLab v4 responses under the project, trimmed to the fields tolva reads. */
const responses: Record<string, unknown> = {
  [`/pipelines?sha=${sha}&order_by=id&sort=desc&per_page=20`]: [
    { id: 12, status: 'running', source: 'merge_request_event' },
    { id: 11, status: 'success', source: 'push' },
  ],
  '/pipelines/11/jobs?per_page=100': [
    { id: 101, name: 'test', artifacts_file: { filename: 'artifacts.zip', size: 1024 } },
    { id: 102, name: 'lint', artifacts_file: null },
  ],
};

function recordedApi(forge = 'gitlab'): ForgeApi {
  return {
    forge,
    json: vi.fn(async (path: string) => {
      if (!(path in responses)) throw new Error(`GET ${path}: 404`);
      return responses[path];
    }) as ForgeApi['json'],
    bytes: vi.fn(async (path: string) => {
      if (path !== '/jobs/101/artifacts') throw new Error(`GET ${path}: 404`);
      return zipOf({
        'tolva-coverage/lcov.info': 'SF:a\n',
        'tolva-tests/junit.xml': '<testsuites/>',
        'other.txt': 'x',
      });
    }),
  };
}

const source = (forge: ForgeApi | undefined) =>
  gitlabCi.artifacts?.({ sha, remote: undefined, forge, env: {}, settings: undefined });

describe('gitlab-ci', () => {
  it('reads files under the artifact name from the newest finished pipeline, downloading once', async () => {
    const api = recordedApi();
    const artifacts = source(api);
    expect(await artifacts?.get('tolva-coverage')).toEqual(new Map([['lcov.info', 'SF:a\n']]));
    expect(await artifacts?.get('tolva-tests')).toEqual(new Map([['junit.xml', '<testsuites/>']]));
    expect(await artifacts?.get('tolva-sbom')).toBeUndefined();
    expect(api.bytes).toHaveBeenCalledTimes(1);
  });

  it('reads nothing through another forge', async () => {
    expect(await source(recordedApi('github'))?.get('tolva-coverage')).toBeUndefined();
    expect(await source(undefined)?.get('tolva-coverage')).toBeUndefined();
  });

  it('names the merge request of a merge request pipeline', async () => {
    expect(await gitlabCi.event?.({ GITLAB_CI: 'true', CI_MERGE_REQUEST_IID: '7' })).toEqual({
      pull: 7,
    });
    expect(await gitlabCi.event?.({ GITLAB_CI: 'true' })).toEqual({});
    expect(await gitlabCi.event?.({})).toBeUndefined();
  });

  it('detects .gitlab-ci.yml', async () => {
    const fs = (files: string[]) => ({
      read: async (path: string) => (files.includes(path) ? 'x' : undefined),
    });
    expect(await gitlabCi.detect(fs(['.gitlab-ci.yml']) as never)).toBe(true);
    expect(await gitlabCi.detect(fs([]) as never)).toBe(false);
  });
});
