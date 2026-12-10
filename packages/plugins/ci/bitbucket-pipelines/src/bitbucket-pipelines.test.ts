import type { ForgeApi } from '@tolva/core';
import { zipOf } from '@tolva/plugin/testing';
import { describe, expect, it, vi } from 'vitest';
import { bitbucketPipelines } from './index.ts';

const sha = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';

/** The Downloads file a pipeline uploaded for the commit, as Bitbucket serves it after its redirect. */
function recordedApi(forge = 'bitbucket', uploaded = true): ForgeApi {
  return {
    forge,
    json: vi.fn(async (path: string) => {
      throw new Error(`GET ${path}: 404`);
    }) as ForgeApi['json'],
    bytes: vi.fn(async (path: string) => {
      if (!uploaded || path !== `/downloads/tolva-${sha}.zip`)
        throw new Error(`Bitbucket GET ${path} failed: 404`);
      return zipOf({
        'tolva-coverage/lcov.info': 'SF:a\n',
        'tolva-tests/junit.xml': '<testsuites/>',
        'other.txt': 'x',
      });
    }),
  };
}

const source = (forge: ForgeApi | undefined) =>
  bitbucketPipelines.artifacts?.({ sha, remote: undefined, forge, env: {}, settings: undefined });

describe('bitbucket-pipelines', () => {
  it('reads files under the artifact name from the commit archive, downloading once', async () => {
    const api = recordedApi();
    const artifacts = source(api);
    expect(await artifacts?.get('tolva-coverage')).toEqual(new Map([['lcov.info', 'SF:a\n']]));
    expect(await artifacts?.get('tolva-tests')).toEqual(new Map([['junit.xml', '<testsuites/>']]));
    expect(await artifacts?.get('tolva-sbom')).toBeUndefined();
    expect(api.bytes).toHaveBeenCalledTimes(1);
  });

  it('reads nothing when the commit has no archive or through another forge', async () => {
    expect(await source(recordedApi('bitbucket', false))?.get('tolva-coverage')).toBeUndefined();
    expect(await source(recordedApi('github'))?.get('tolva-coverage')).toBeUndefined();
    expect(await source(undefined)?.get('tolva-coverage')).toBeUndefined();
  });

  it('fails on other download errors', async () => {
    const api = recordedApi();
    vi.mocked(api.bytes).mockRejectedValueOnce(new Error('Bitbucket GET x failed: 500'));
    await expect(source(api)?.get('tolva-coverage')).rejects.toThrow('500');
  });

  it('names the pull request of a pull request pipeline', async () => {
    const run = { BITBUCKET_BUILD_NUMBER: '12' };
    expect(await bitbucketPipelines.event?.({ ...run, BITBUCKET_PR_ID: '7' })).toEqual({ pull: 7 });
    expect(await bitbucketPipelines.event?.(run)).toEqual({});
    expect(await bitbucketPipelines.event?.({})).toBeUndefined();
  });

  it('detects bitbucket-pipelines.yml and uploads the archive the reader expects', async () => {
    const fs = (files: string[]) => ({
      read: async (path: string) => (files.includes(path) ? 'x' : undefined),
    });
    expect(await bitbucketPipelines.detect(fs(['bitbucket-pipelines.yml']) as never)).toBe(true);
    expect(await bitbucketPipelines.detect(fs([]) as never)).toBe(false);
    expect(bitbucketPipelines.artifactSetup?.snippet).toContain('tolva-$BITBUCKET_COMMIT.zip');
  });
});
