import { describe, expect, it } from 'vitest';
import { claimCasesMarker, readClaimCasesMarkers } from './claim-cases-marker.ts';

describe('claim cases markers', () => {
  it.each([
    [
      'one marker per line',
      `x\n\n${claimCasesMarker('order-list')}\n\n${claimCasesMarker('a.b')}`,
      ['order-list', 'a.b'],
    ],
    ['no marker', 'Cases drafted.', []],
    ['a marker inside a line', `see ${claimCasesMarker('order-list')}`, []],
  ])('reads %s', (_name, body, features) => {
    expect(readClaimCasesMarkers(body)).toEqual(features);
  });

  it('refuses an id that could close the comment', () => {
    expect(() => claimCasesMarker('x -->')).toThrow('Invalid feature id');
  });
});
