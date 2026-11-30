import { describe, expect, it } from 'vitest';
import { sourcePattern } from './source-files.ts';

describe('sourcePattern', () => {
  it.each([
    [[], undefined],
    [[{ id: 'a' }], undefined],
    [[{ id: 'a', sourceExtensions: ['py'] }], '**/*.py'],
    [
      [
        { id: 'a', sourceExtensions: ['ts', 'js'] },
        { id: 'b', sourceExtensions: ['js', 'rb'] },
      ],
      '**/*.{ts,js,rb}',
    ],
  ])('%j → %s', (ecosystems, pattern) => {
    expect(sourcePattern(ecosystems)).toBe(pattern);
  });
});
