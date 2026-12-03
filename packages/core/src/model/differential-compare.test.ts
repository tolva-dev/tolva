import { describe, expect, it } from 'vitest';
import { differenceOf, type CapturedRun } from './differential-compare.ts';
import { lineDiff } from './line-diff.ts';

const run = (overrides: Partial<CapturedRun>): CapturedRun => ({
  exitCode: 0,
  timedOut: false,
  stdout: '',
  ...overrides,
});
const stdout = { compare: 'stdout' } as const;
const files = { compare: 'files' } as const;

describe('differenceOf', () => {
  it.each([
    ['equal output', stdout, run({ stdout: 'a' }), run({ stdout: 'a' })],
    [
      'output equal once normalized',
      { ...stdout, normalize: [{ pattern: String.raw`\d+ms`, replace: '' }] },
      run({ stdout: 'took 3ms' }),
      run({ stdout: 'took 15ms' }),
    ],
    ['equal files', files, run({ files: { a: '1' } }), run({ files: { a: '1' } })],
  ])('finds no difference for %s', (_, check, base, head) => {
    expect(differenceOf(check, base, head)).toBeUndefined();
  });

  it.each([
    [stdout, run({}), run({ exitCode: 1 }), 'exit 0 → 1'],
    [stdout, run({}), run({ timedOut: true }), 'exit 0 → timed out'],
    [stdout, run({ stdout: 'a\nb' }), run({ stdout: 'a\nc' }), 'stdout differs'],
    [stdout, run({ stdout: 'a' }), run({ exitCode: 2, stdout: 'b' }), 'exit 0 → 2; stdout differs'],
    [
      files,
      run({ files: { a: '1', b: '1' } }),
      run({ files: { a: '2', c: '1' } }),
      'files differ: `a`, `b`, `c`',
    ],
  ])('summarizes %#', (check, base, head, summary) => {
    expect(differenceOf(check, base, head)?.summary).toBe(summary);
  });

  it('diffs each differing file', () => {
    const base = run({ files: { 'out/a.txt': 'x\ny', gone: '' } });
    const head = run({ files: { 'out/a.txt': 'x\nz' } });
    expect(differenceOf(files, base, head)?.diff).toEqual([
      '@@ gone @@',
      '- (only on the base)',
      '@@ out/a.txt @@',
      '@@ line 2 @@',
      '- y',
      '+ z',
    ]);
  });

  it('caps a long diff', () => {
    const lines = (n: number, prefix: string) =>
      Array.from({ length: n }, (_, i) => `${prefix}${i}`).join('\n');
    const many = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`f${i}`, lines(9, 'b')]));
    const changed = Object.fromEntries(Object.keys(many).map((key) => [key, lines(9, 'h')]));
    const diff = differenceOf(files, run({ files: many }), run({ files: changed }))?.diff ?? [];
    expect(diff).toHaveLength(41);
    expect(diff.at(-1)).toMatch(/^… \d+ more line\(s\)$/);
  });
});

describe('lineDiff', () => {
  it.each([
    ['a', 'a', []],
    ['a\nb\nc', 'a\nx\nc', ['@@ line 2 @@', '- b', '+ x']],
    ['a\nb', 'a\nb\nc', ['@@ line 3 @@', '+ c']],
    ['a\nb\nc', 'c', ['@@ line 1 @@', '- a', '- b']],
    ['x'.repeat(250), 'y', ['@@ line 1 @@', `- ${'x'.repeat(200)}…`, '+ y']],
  ])('diffs %j against %j', (base, head, expected) => {
    expect(lineDiff(base, head)).toEqual(expected);
  });

  it('caps each side', () => {
    const base = Array.from({ length: 12 }, (_, i) => `l${i}`).join('\n');
    expect(lineDiff(base, '')).toEqual([
      '@@ line 1 @@',
      ...Array.from({ length: 8 }, (_, i) => `- l${i}`),
      '- … 4 more line(s)',
      '+ ',
    ]);
  });
});

describe('differenceOf with bytes', () => {
  const binary = (...values: number[]) => new Uint8Array(values);

  it.each([
    [
      stdout,
      run({ stdout: binary(0xff, 1) }),
      run({ stdout: binary(0xff, 2) }),
      'stdout differs (bytes)',
    ],
    [
      files,
      run({ files: { 'a.bin': binary(0xff) } }),
      run({ files: { 'a.bin': binary(0xfe) } }),
      'files differ: `a.bin`',
    ],
  ])('compares output that is not UTF-8 by its bytes %#', (check, base, head, summary) => {
    expect(differenceOf(check, base, head)?.summary).toBe(summary);
  });

  it('finds no difference between equal bytes', () => {
    expect(
      differenceOf(stdout, run({ stdout: binary(0xff) }), run({ stdout: binary(0xff) })),
    ).toBeUndefined();
  });
});
