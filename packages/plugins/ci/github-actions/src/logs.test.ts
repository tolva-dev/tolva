import { readFileSync } from 'node:fs';
import type { ForgeApi } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { githubActions } from './index.ts';
import { failingSteps } from './log-sections.ts';

/** A real job log of a lint failure, its credentials replaced by placeholders. */
const recorded = readFileSync(new URL('recorded/check-job.txt', import.meta.url), 'utf8');

const steps = (conclusion: string) => [
  { name: 'Run pnpm install --frozen-lockfile', conclusion: 'success' },
  { name: 'Run pnpm lint', conclusion },
];

const responses: Record<string, unknown> = {
  '/actions/runs?head_sha=abc&per_page=20': {
    workflow_runs: [
      { id: 2, status: 'completed' },
      { id: 1, status: 'completed' },
      { id: 3, status: 'in_progress' },
    ],
  },
  '/actions/runs/2/jobs?filter=latest&per_page=100': {
    jobs: [
      { id: 21, name: 'check', conclusion: 'failure', html_url: 'u/21', steps: steps('failure') },
      { id: 22, name: 'docs', conclusion: 'success', steps: [] },
    ],
  },
  '/actions/runs/1/jobs?filter=latest&per_page=100': {
    jobs: [{ id: 11, name: 'check', conclusion: 'failure', steps: steps('failure') }],
  },
};

function recordedApi(): ForgeApi {
  return {
    forge: 'github',
    json: vi.fn(async (path: string) => {
      if (!(path in responses)) throw new Error(`GET ${path}: 404`);
      return responses[path];
    }) as ForgeApi['json'],
    bytes: vi.fn(async (path: string) => {
      if (path !== '/actions/jobs/21/logs') throw new Error(`GET ${path}: 404`);
      return new TextEncoder().encode(recorded);
    }),
  };
}

const read = (forge: ForgeApi | undefined, checks: string[]) =>
  githubActions.failedLogs?.({
    sha: 'abc',
    remote: undefined,
    forge,
    env: {},
    settings: {},
    checks,
  });

describe('github-actions failed logs', () => {
  it('reads the newest failing job of each failing check, with its failing step marked', async () => {
    const [log, ...rest] = (await read(recordedApi(), ['check', 'docs', 'other'])) ?? [];
    expect(rest).toEqual([]);
    expect(log).toMatchObject({ check: 'check', job: '21', url: 'u/21' });
    expect(log?.text).toBe(recorded.replace(/^\uFEFF/, ''));
    expect(log?.steps).toEqual([{ name: 'Run pnpm lint', lines: { start: 36, end: 50 } }]);
    const lines = recorded.split('\n');
    expect(lines[35]).toContain('##[group]Run pnpm lint');
    expect(lines[47]).toContain('##[error]Process completed with exit code 1.');
  });

  it('reads nothing through another forge or without failing checks', async () => {
    expect(await read({ ...recordedApi(), forge: 'gitlab' }, ['check'])).toEqual([]);
    expect(await read(recordedApi(), [])).toEqual([]);
    expect(await read(undefined, ['check'])).toEqual([]);
  });
});

describe('failingSteps', () => {
  it.each([
    ['no error', 'a\n##[group]Run x\nb', ['x'], [{ name: 'x' }]],
    [
      'an error in the last step',
      'a\n##[group]Run x\n##[error]boom',
      [],
      [{ name: 'the step with the first error', lines: { start: 2, end: 3 } }],
    ],
    [
      'an error before any step',
      '##[error]early\n##[group]Run y',
      ['a', 'b'],
      [{ name: 'a', lines: { start: 1, end: 1 } }, { name: 'b' }],
    ],
  ])('marks %s', (_, text, names, expected) => {
    expect(failingSteps(text, names)).toEqual(expected);
  });
});
