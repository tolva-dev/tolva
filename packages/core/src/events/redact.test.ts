import { describe, expect, it } from 'vitest';
import { redactArgs, redactOutput } from './redact.ts';

describe('redactArgs', () => {
  it.each([
    [
      ['7', '--json'],
      ['7', '--json'],
    ],
    [
      ['--token', 'abc', '--json'],
      ['--token', '***', '--json'],
    ],
    [['--api-key=abc'], ['--api-key=***']],
    [
      ['--client-secret', 'x'],
      ['--client-secret', '***'],
    ],
    [
      ['--PASSWORD=x', '--loops=record'],
      ['--PASSWORD=***', '--loops=record'],
    ],
    [
      ['--token', '--dry-run'],
      ['--token', '--dry-run'],
    ],
    [
      ['token', 'abc'],
      ['token', 'abc'],
    ],
  ])('masks %j as %j', (args, expected) => {
    expect(redactArgs(args)).toEqual(expected);
  });
});

describe('redactOutput', () => {
  const env = {
    GH_TOKEN: 'ghs-0123456789',
    API_KEY: 'k-abcdefgh',
    SHORT_SECRET: 'abc',
    HOME: '/home/someone',
  };

  it.each([
    ['token ghs-0123456789 found', 'token *** found'],
    ['k-abcdefgh and ghs-0123456789', '*** and ***'],
    ['abc stays: too short to mask', 'abc stays: too short to mask'],
    ['/home/someone is not secret-like', '/home/someone is not secret-like'],
  ])('masks %j as %j', (text, expected) => {
    expect(redactOutput(text, env)).toBe(expected);
  });
});
