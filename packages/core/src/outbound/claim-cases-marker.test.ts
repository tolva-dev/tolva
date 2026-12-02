import { describe, expect, it } from 'vitest';
import { claimCasesMarker } from './claim-cases-marker.ts';

describe('claimCasesMarker', () => {
  it.each([
    ['order-list', '<!-- tolva:claim-cases order-list -->'],
    ['a.b_c', '<!-- tolva:claim-cases a.b_c -->'],
  ])('marks %s', (feature, marker) => {
    expect(claimCasesMarker(feature)).toBe(marker);
  });

  it('refuses an id that could close the comment', () => {
    expect(() => claimCasesMarker('x -->')).toThrow('Invalid feature id');
  });
});
