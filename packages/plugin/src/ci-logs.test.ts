import { describe, expect, it } from 'vitest';
import { jobsOfChecks } from './ci-logs.ts';

describe('jobsOfChecks', () => {
  it.each([
    [[], ['a'], []],
    [[{ name: 'a', id: 1 }], [], []],
    [
      [
        { name: 'a', id: 2 },
        { name: 'b', id: 3 },
        { name: 'a', id: 1 },
      ],
      ['a'],
      [{ name: 'a', id: 2 }],
    ],
  ])('keeps the first job of each failing check in %j', (jobs, checks, expected) => {
    expect(jobsOfChecks(jobs, checks)).toEqual(expected);
  });
});
