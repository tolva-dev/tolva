import { describe, expect, it } from 'vitest';
import { readWorkTypeMarker, workTypeMarker } from './work-type-marker.ts';

describe('workTypeMarker', () => {
  it('reads back the work type it wrote, on a line of its own', () => {
    const body = `Implements #3.\n\n${workTypeMarker('bug-fix')}\n\n<!-- tolva:own -->`;
    expect(readWorkTypeMarker(body)).toBe('bug-fix');
  });

  it.each([
    ['no marker', 'Implements #3.'],
    ['a marker inside a line', 'see <!-- tolva:work-type bug-fix --> here'],
    ['an invalid work type', '<!-- tolva:work-type Bug Fix -->'],
  ])('reads nothing from %s', (_, body) => {
    expect(readWorkTypeMarker(body)).toBeUndefined();
  });

  it('refuses a work type that is not an id', () => {
    expect(() => workTypeMarker('a -->')).toThrow('Invalid work type');
  });
});
