import { describe, expect, it } from 'vitest';
import { candidateType } from './work-type.ts';

describe('candidateType', () => {
  it.each([
    ['bench/regression', 'perf-improve'],
    ['bench/slow', 'perf-improve'],
    ['complexity/function', 'signal-fix'],
  ])('types a candidate of %s as %s', (rule, type) => {
    expect(candidateType({ rule })).toBe(type);
  });

  it('falls back to signal-fix when no rule types it', () => {
    expect(candidateType({ rule: 'bench/slow' }, [])).toBe('signal-fix');
  });
});
