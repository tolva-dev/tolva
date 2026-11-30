import { describe, expect, it } from 'vitest';
import { testFiles } from './test-files.ts';

describe('testFiles', () => {
  const kotlin = { testFiles: [/Test\.kt$/] };

  it.each([
    ['tests/a.py', [], true],
    ['src/__tests__/a.ts', [], true],
    ['src/a.test.ts', [], true],
    ['spec/order_spec.rb', [], true],
    ['pkg/a_test.go', [], true],
    ['src/a.ts', [], false],
    ['src/OrderTest.kt', [], false],
    ['src/OrderTest.kt', [kotlin], true],
    ['src/Order.kt', [kotlin], false],
  ])('%s with %j → %s', (path, ecosystems, expected) => {
    expect(testFiles(ecosystems)(path)).toBe(expected);
  });
});
