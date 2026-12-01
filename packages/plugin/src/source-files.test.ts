import { describe, expect, it } from 'vitest';
import { isGenerated, sourcePattern } from './source-files.ts';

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

describe('isGenerated', () => {
  const declarations = [{ id: 'a', generatedSuffixes: ['.d.ts'] }];

  it.each([
    ['dist/index.js', [], true],
    ['src/vendor/lib.go', [], true],
    ['public/app.min.js', [], true],
    ['src/index.d.ts', declarations, true],
    ['src/index.d.ts', [], false],
    ['src/index.ts', declarations, false],
  ])('%s with %j → %s', (path, ecosystems, generated) => {
    expect(isGenerated(path, ecosystems)).toBe(generated);
  });
});
