import type { ForgeApi } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { gitlabCi } from './index.ts';
import { failingSection } from './logs.ts';

/** A job trace in GitLab's format: collapsible sections around each phase of the job. */
const trace = [
  'Running with gitlab-runner 17.0.0',
  '\u001b[0Ksection_start:1733300000:prepare_script\r\u001b[0KPreparing environment',
  '\u001b[0Ksection_end:1733300001:prepare_script\r\u001b[0K',
  '\u001b[0Ksection_start:1733300002:step_script\r\u001b[0KExecuting "step_script" stage',
  '$ pnpm lint',
  '[warn] src/a.ts',
  '\u001b[0Ksection_end:1733300009:step_script\r\u001b[0K',
  'Cleaning up project directory and file based variables',
  'ERROR: Job failed: exit code 1',
].join('\n');

const responses: Record<string, unknown> = {
  '/pipelines?sha=abc&order_by=id&sort=desc&per_page=20': [
    { id: 9, status: 'running' },
    { id: 8, status: 'failed' },
  ],
  '/pipelines/8/jobs?scope[]=failed&per_page=100': [
    { id: 81, name: 'lint', web_url: 'u/81' },
    { id: 82, name: 'other' },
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
      if (path !== '/jobs/81/trace') throw new Error(`GET ${path}: 404`);
      return new TextEncoder().encode(trace);
    }),
  };
}

const read = (forge: ForgeApi, checks: string[]) =>
  gitlabCi.failedLogs?.({ sha: 'abc', remote: undefined, forge, env: {}, settings: {}, checks });

describe('gitlab-ci failed logs', () => {
  it('reads the trace of each failing check’s job from the newest finished pipeline', async () => {
    expect(await read(recordedApi(), ['lint'])).toEqual([
      {
        check: 'lint',
        job: '81',
        url: 'u/81',
        steps: [{ name: 'step_script', lines: { start: 4, end: 7 } }],
        text: trace,
      },
    ]);
    expect(await read(recordedApi('github'), ['lint'])).toEqual([]);
  });

  it('marks no section in a trace without GitLab’s failure line', () => {
    expect(failingSection('section_start:1:step_script\nok')).toEqual([]);
  });
});
