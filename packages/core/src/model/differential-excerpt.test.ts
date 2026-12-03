import { describe, expect, it } from 'vitest';
import type { CapturedRun } from './differential-compare.ts';
import { runExcerpt } from './differential-excerpt.ts';

const run = (overrides: Partial<CapturedRun>): CapturedRun => ({
  exitCode: 0,
  timedOut: false,
  stdout: '',
  ...overrides,
});

describe('runExcerpt', () => {
  it.each([
    ['stdout', run({ stdout: 'hello' }), 'exit 0\nhello'],
    ['a timeout', run({ timedOut: true, stdout: 'x' }), 'exit timed out\nx'],
    [
      'bytes',
      run({ exitCode: 1, stdout: new Uint8Array([0xff]) }),
      /^exit 1\n\(binary: 1 bytes, sha256 [0-9a-f]{16}\)$/,
    ],
  ])('shows %s', (_, given, expected) => {
    expect(runExcerpt({ compare: 'stdout' }, given)).toMatch(expected);
  });

  it('shows each file written', () => {
    const given = run({ files: { 'a.txt': 'one', 'b.txt': 'two' } });
    expect(runExcerpt({ compare: 'files' }, given)).toBe(
      'exit 0\n== a.txt ==\none\n== b.txt ==\ntwo',
    );
  });

  it('caps a long output', () => {
    const excerpt = runExcerpt({ compare: 'stdout' }, run({ stdout: 'x'.repeat(30) }), 10);
    expect(excerpt).toBe(`exit 0\nxxx\n… 27 more character(s)`);
  });
});
