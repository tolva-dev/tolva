import { describe, expect, it } from 'vitest';
import { judgedResult, unjudgedResult } from './case-judgment.ts';

const run = { exitCode: 1, stdout: '', stderr: 'Error: order\n  nope not found', timedOut: false };

describe('judgedResult', () => {
  it.each([
    {
      name: 'a pass',
      result: { verdict: 'pass' as const, reason: 'names the id', evidence: null },
      expected: { status: 'pass', reason: 'names the id', judgedBy: 'claude' },
    },
    {
      name: 'a fail quoting the output, whitespace aside',
      result: { verdict: 'fail' as const, reason: 'no hint', evidence: 'order nope  not found' },
      expected: { status: 'fail', reason: 'no hint ("order nope not found")', judgedBy: 'claude' },
    },
    {
      name: 'a fail resting on an absence',
      result: { verdict: 'fail' as const, reason: 'no usage\nline', evidence: null },
      expected: { status: 'fail', reason: 'no usage line', judgedBy: 'claude' },
    },
    {
      name: 'a fail quoting text that is not in the output',
      result: { verdict: 'fail' as const, reason: 'r', evidence: 'invented' },
      expected: { status: 'error', reason: 'claude quoted text the output does not contain' },
    },
    {
      name: 'a fail quoting only whitespace',
      result: { verdict: 'fail' as const, reason: 'r', evidence: ' \n' },
      expected: { status: 'error', reason: 'claude quoted text the output does not contain' },
    },
  ])('$name', ({ result, expected }) => {
    expect(judgedResult(result, run, 'claude')).toEqual(expected);
  });
});

describe('unjudgedResult', () => {
  it('errors with why', () => {
    expect(unjudgedResult('no agent')).toEqual({ status: 'error', reason: 'not judged: no agent' });
  });
});
