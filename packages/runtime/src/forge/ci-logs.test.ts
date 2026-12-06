import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { writeLogFiles } from './ci-log-files.ts';
import { cleanLog } from './ci-logs.ts';

const recordedPath = '../../../plugins/ci/github-actions/src/recorded/check-job.txt';

/** The recorded GitHub Actions log with fake credentials where the real ones were. */
async function recordedLog(): Promise<string> {
  const text = await readFile(new URL(recordedPath, import.meta.url), 'utf8');
  return text
    .replace('{{GITHUB_TOKEN}}', `ghs_${'Ab3'.repeat(12)}`)
    .replace('{{BASIC_AUTH}}', 'eC1hY2Nlc3MtdG9rZW46c2VjcmV0')
    .replace('{{NPM_TOKEN}}', 'npm-registry-value');
}

const log = (text: string, lines = { start: 36, end: 50 }) => ({
  check: 'check',
  job: '21',
  provider: 'github-actions',
  steps: [{ name: 'Run pnpm lint', lines }],
  text,
});

describe('cleanLog', () => {
  it('masks the credentials in a recorded job log and keeps its lines', async () => {
    const text = await recordedLog();
    const cleaned = cleanLog(log(text), { NPM_TOKEN: 'npm-registry-value' });
    expect(cleaned.text).not.toMatch(/ghs_|eC1hY2Nl|npm-registry-value/);
    expect(cleaned.text).toContain('AUTHORIZATION: ***');
    expect(cleaned.text.split('\n')).toHaveLength(text.split('\n').length);
    expect(cleaned.steps).toEqual(log(text).steps);
  });

  it('keeps the end of a long log and moves the failing step with the cut', () => {
    const text = ['one', 'two', 'three', 'four', 'five'].join('\n');
    expect(cleanLog(log(text, { start: 3, end: 4 }), {}, 12)).toMatchObject({
      text: 'four\nfive',
      steps: [{ name: 'Run pnpm lint' }],
    });
    expect(cleanLog(log(text, { start: 2, end: 5 }), {}, 12).steps).toEqual([
      { name: 'Run pnpm lint', lines: { start: 1, end: 2 } },
    ]);
  });
});

describe('writeLogFiles', () => {
  it('writes one file per job and an index, and lists a check without a log by name', async () => {
    const dir = join(await temporaryDirectory('tolva-ci-logs-'), 'logs');
    const written = await writeLogFiles(dir, 'abc', ['check', 'docs'], [log('x\n')]);
    const file = join(dir, 'check.21.log');
    expect(written.checks).toEqual([
      { name: 'check', provider: 'github-actions', job: '21', steps: log('').steps, file },
      { name: 'docs' },
    ]);
    expect(await readFile(file, 'utf8')).toBe('x\n');
    expect(JSON.parse(await readFile(written.index ?? '', 'utf8'))).toEqual({
      head: 'abc',
      checks: written.checks,
    });
  });

  it('writes nothing without logs', async () => {
    const dir = join(await temporaryDirectory('tolva-ci-logs-'), 'logs');
    expect(await writeLogFiles(dir, 'abc', ['docs'], [])).toEqual({ checks: [{ name: 'docs' }] });
  });
});
