import { describe, expect, it } from 'vitest';
import type { GainItem } from './gains.ts';
import { explainedScoring } from './tradeoff-gains.ts';

const route: GainItem = { kind: 'route', name: 'GET /a', path: 'a.ts', line: 1 };
const gains = (count: number) => ({
  status: 'measured' as const,
  added: Array.from({ length: count }, () => route),
  removed: [],
});
const label = 'an untyped human pull request';

describe('explainedScoring', () => {
  it.each([
    [
      'explains 50 lines a gain',
      1000,
      1400,
      2,
      undefined,
      { relative: true, growth: 1.1, explained: { lines: 100, of: 400, gains: 2 } },
    ],
    [
      'explains no more than was added',
      1000,
      1040,
      2,
      undefined,
      { relative: true, growth: 1.04, explained: { lines: 40, of: 40, gains: 2 } },
    ],
    ['follows linesPerGain', 1000, 1400, 2, 200, { relative: true, growth: 1.4 }],
    ['keeps absolute deltas without a gain', 1000, 1400, 0, undefined, { relative: false }],
    [
      'scores a shrinking change against its growth',
      1000,
      900,
      0,
      undefined,
      { relative: true, growth: 0.9 },
    ],
  ] as const)('%s', (_, base, head, count, linesPerGain, expected) => {
    expect(explainedScoring(label, { base, head }, gains(count), linesPerGain)).toMatchObject(
      expected,
    );
  });

  it('says what the gains explain', () => {
    expect(explainedScoring(label, { base: 1000, head: 1400 }, gains(1)).reason).toBe(
      'an untyped human pull request gains routes +1, explaining 50 of 400 added lines at 50 a gain',
    );
  });
});
