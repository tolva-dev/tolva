import { describe, expect, it } from 'vitest';
import { isGenerated, isTestFile, sourcePattern } from './source-files.ts';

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
    ['target/debug/main.rs', [], true],
    ['web/.next/page.js', [], true],
    ['src/distance.ts', [], false],
    ['src/out', [], true],
    ['src/admin.ts', [], false],
  ])('%s with %j → %s', (path, ecosystems, generated) => {
    expect(isGenerated(path, ecosystems)).toBe(generated);
  });
});

describe('isTestFile', () => {
  it.each([
    ['src/a.test.ts', true],
    ['src/a.spec.js', true],
    ['pkg/a_test.go', true],
    ['spec/a_spec.rb', true],
    ['tests/helpers.py', true],
    ['src/__tests__/a.js', true],
    ['test', true],
    ['src/test', true],
    ['src/a.ts', false],
    ['src/testing/a.ts', false],
    ['latest/a.ts', false],
    ['src.test.d/a.ts', false],
    ['src/attest.ts', false],
  ])('%s → %s', (path, test) => {
    expect(isTestFile(path)).toBe(test);
  });
});
