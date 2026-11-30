import { describe, expect, it } from 'vitest';
import { differentialChecksSchema, normalized, normalizerSchema } from './differential-checks.ts';

const parse = (check: object) => differentialChecksSchema.safeParse([check]);

describe('differentialChecksSchema', () => {
  it.each([
    [{ name: 'help', run: 'cli --help', compare: 'stdout' }],
    [{ name: 'fmt', run: 'fmt {input}', inputs: 'fixtures/*.txt', compare: 'stdout' }],
    [{ name: 'build', run: 'gen {input} {out}', inputs: ['a.md'], compare: 'files' }],
    [{ name: 'log', run: 'x', compare: 'stdout', normalize: [{ pattern: String.raw`\d+ms` }] }],
  ])('accepts %j', (check) => {
    expect(parse(check).success).toBe(true);
  });

  it.each([
    ['no compare', { name: 'x', run: 'x' }],
    ['inputs without {input}', { name: 'x', run: 'x', inputs: 'a', compare: 'stdout' }],
    ['files without {out}', { name: 'x', run: 'x', compare: 'files' }],
    ['an unknown key', { name: 'x', run: 'x', compare: 'stdout', stderr: true }],
    [
      'a backtracking pattern',
      { name: 'x', run: 'x', compare: 'stdout', normalize: [{ pattern: '(a+)+' }] },
    ],
  ])('rejects %s', (_, check) => {
    expect(parse(check).success).toBe(false);
  });
});

describe('normalized', () => {
  const normalizers = (list: object[]) => list.map((each) => normalizerSchema.parse(each));

  it.each([
    ['took 12ms\n', [{ pattern: String.raw`\d+ms`, replace: '<ms>' }], 'took <ms>\n'],
    ['at 2026-12-01\nok', [{ pattern: '^at .*$' }], '\nok'],
    ['id=7 id=8', [{ pattern: String.raw`id=(\d)`, replace: '[$1]' }], '[7] [8]'],
    ['/tmp/a/x /tmp/a/y', [{ text: '/tmp/a/', replace: '$&' }], '$&x $&y'],
    [
      'a b',
      [
        { text: 'a', replace: 'b' },
        { text: 'b', replace: 'c' },
      ],
      'c c',
    ],
  ])('normalizes %j', (text, list, expected) => {
    expect(normalized(text, normalizers(list))).toBe(expected);
  });
});
