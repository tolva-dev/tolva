import { describe, expect, it } from 'vitest';
import { withoutMarkers } from './marker-strip.ts';

describe('withoutMarkers', () => {
  it.each([
    ['plain', 'plain'],
    ['a <!-- note --> b', 'a <!-- note --> b'],
    ['a <!-- tolva:own --> b', 'a  b'],
    ['a <!-- tolva:revise 1 -->b<!-- tolva:own -->', 'a b'],
    ['keep <!-- tolva:own', 'keep '],
    ['<!<!-- tolva:x -->-- tolva:own -->', ''],
    ['<!-- <!-- tolva:own --> -->', '<!--  -->'],
    ['<!-- tolva', '<!-- tolva'],
  ])('renders %j as %j', (text, expected) => {
    expect(withoutMarkers(text)).toBe(expected);
  });

  it('handles long untrusted input quickly', () => {
    expect(withoutMarkers('<!-- tolva:'.repeat(50_000))).toBe('');
  });
});
