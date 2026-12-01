import { describe, expect, it } from 'vitest';
import { byteOffset } from './row-column.ts';

describe('byteOffset', () => {
  const content = 'ab\ndef grüße(x)\n';
  it.each([
    [[1, 1], 0],
    [[2, 1], 3],
    [[2, 11], 3 + Buffer.byteLength('def grüße(')],
    [[3, 1], Buffer.byteLength(content)],
  ] as [[number, number], number][])('finds %j at byte %i', (position, expected) => {
    expect(byteOffset(content, position)).toBe(expected);
  });
});
