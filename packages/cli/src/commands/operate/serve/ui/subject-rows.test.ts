import type { RunEvent } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { subjectRows } from './subject-rows.ts';

const event = (kind: string, subject: object, payload: object, at: string) =>
  ({ kind, repo: 'o/r', at, subject, payload }) as unknown as RunEvent;
const run = (number: number, command: string, code: number, at: string, kind = 'pull') =>
  event('command/run', { kind, number }, { command, code, args: [] }, at);

describe('subjectRows', () => {
  it('reads each subject’s state, verdict, and newest command, most recent first', () => {
    const rows = subjectRows([
      run(2, 'stage:land', 3, '2026-12-06T10:00:00Z'),
      event('verdict', { kind: 'pull', number: 2 }, { verdict: 'pass' }, '2026-12-06T09:30:00Z'),
      run(2, 'stage:verify', 0, '2026-12-06T09:00:00Z'),
      event(
        'pull/outcome',
        { kind: 'pull', number: 1 },
        { outcome: 'merged' },
        '2026-12-05T10:00:00Z',
      ),
      run(1, 'stage:land', 0, '2026-12-05T09:00:00Z'),
      run(7, 'stage:build', 0, '2026-12-04T09:00:00Z', 'issue'),
      event(
        'command/run',
        { kind: 'repository' },
        { command: 'quality:record', code: 0 },
        '2026-12-04T08:00:00Z',
      ),
    ]);
    expect(rows).toEqual([
      {
        repo: 'o/r',
        kind: 'pull',
        number: 2,
        state: 'open',
        verdict: 'pass',
        lastCommand: 'stage:land',
        lastCode: 3,
        runs: 2,
        lastAt: '2026-12-06T10:00:00Z',
      },
      {
        repo: 'o/r',
        kind: 'pull',
        number: 1,
        state: 'merged',
        verdict: undefined,
        lastCommand: 'stage:land',
        lastCode: 0,
        runs: 1,
        lastAt: '2026-12-05T09:00:00Z',
      },
      {
        repo: 'o/r',
        kind: 'issue',
        number: 7,
        state: 'open',
        verdict: undefined,
        lastCommand: 'stage:build',
        lastCode: 0,
        runs: 1,
        lastAt: '2026-12-04T09:00:00Z',
      },
    ]);
  });
});
