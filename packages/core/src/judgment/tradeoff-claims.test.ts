import { describe, expect, it } from 'vitest';
import type { DiffReport } from '../signals/diff.ts';
import { claimFindings } from './tradeoff-claims.ts';

const quality = (fingerprints: string[]) =>
  ({
    aspects: [{ indicators: [{ signals: fingerprints.map((fingerprint) => ({ fingerprint })) }] }],
  }) as unknown as DiffReport;

describe('claimFindings', () => {
  it('finds no effect when every claimed signal is still on the head', () => {
    const [finding, ...rest] = claimFindings(quality(['a', 'b', 'c']), {
      rule: 'unused/file',
      fingerprints: ['a', 'b'],
    });
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({
      ...{ kind: 'tradeoff/no-effect', subject: 'unused/file' },
      message: expect.stringContaining('all 2 remain'),
    });
  });

  it.each([
    ['fixed at least one', ['a'], { rule: 'r', fingerprints: ['a', 'b'] }],
    ['claims nothing', ['a'], { rule: 'r', fingerprints: [] }],
    ['has no marker', ['a'], undefined],
  ])('finds nothing when the change %s', (_, present, claimed) => {
    expect(claimFindings(quality(present), claimed)).toEqual([]);
  });
});
