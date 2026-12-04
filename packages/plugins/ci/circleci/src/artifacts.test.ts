import type { CiArtifactContext } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { recordedFetch, sha } from './api.fixtures.ts';
import { circleci } from './index.ts';

function source(overrides: Partial<CiArtifactContext> = {}) {
  const recorded = recordedFetch();
  const context = {
    sha,
    forge: undefined,
    remote: 'git@github.com:o/r.git',
    env: { CIRCLE_TOKEN: 'secret' },
    settings: undefined,
    fetch: recorded.fetch,
    ...overrides,
  };
  return { artifacts: circleci.artifacts?.(context), calls: recorded.calls };
}

const filesOf = async (name: string, overrides?: Partial<CiArtifactContext>) =>
  Object.fromEntries((await source(overrides).artifacts?.get(name)) ?? []);

describe('circleci artifacts', () => {
  it('reads the files a job stored under the artifact name for the commit', async () => {
    expect(await filesOf('tolva-coverage')).toEqual({
      'lcov.info': 'SF:src/a.ts\nDA:1,1\nend_of_record\n',
    });
    expect(await filesOf('tolva-findings')).toEqual({ 'lint.sarif': '{"runs":[]}' });
  });

  it('reads a bundle whose files span several pages of a job’s artifacts', async () => {
    expect(await filesOf('tolva-measure')).toEqual({
      'tolva-measure.json': '{"version":1}',
      'tolva-tools/0a1b.json': '{"stdout":""}',
    });
  });

  it('keeps a path stored by several parallel nodes once per node', async () => {
    expect(await filesOf('tolva-tests')).toEqual({
      '101.0/junit.xml': '<testsuite name="node 0"/>',
      '101.1/junit.xml': '<testsuite name="node 1"/>',
    });
  });

  it('reads nothing for an artifact no job stored', async () => {
    expect(await source().artifacts?.get('tolva-sbom')).toBeUndefined();
  });

  it('lists the pipelines once for every artifact it reads', async () => {
    const { artifacts, calls } = source();
    await artifacts?.get('tolva-coverage');
    await artifacts?.get('tolva-sbom');
    expect(calls.filter((call) => call.url.includes('/pipeline?'))).toHaveLength(1);
  });

  it('sends the token to CircleCI hosts only', async () => {
    const { artifacts, calls } = source({ settings: { token: 'configured' } });
    await artifacts?.get('tolva-coverage');
    expect(calls.map((call) => call.headers['Circle-Token'])).toEqual(
      calls.map(() => 'configured'),
    );
    const anonymous = source({ env: {} });
    await anonymous.artifacts?.get('tolva-coverage');
    expect(anonymous.calls.every((call) => !('Circle-Token' in call.headers))).toBe(true);
  });

  it('reads nothing for an origin CircleCI cannot name', async () => {
    const { artifacts, calls } = source({ remote: '/tmp/origin.git' });
    expect(await artifacts?.get('tolva-coverage')).toBeUndefined();
    expect(calls).toEqual([]);
  });

  it('surfaces API failures without the token', async () => {
    const failing = source({ settings: { project: 'gh/o/missing' } }).artifacts;
    const error = await failing?.get('tolva-coverage').catch((thrown: Error) => thrown);
    expect(String(error)).toContain('failed: 404');
    expect(String(error)).not.toContain('secret');
  });
});
