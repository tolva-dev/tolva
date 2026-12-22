import { describe, expect, it, vi } from 'vitest';
import { memoizeWeak } from './memo.ts';

describe('memoizeWeak', () => {
  it('computes once per pair of arguments', () => {
    const fn = vi.fn((a: number[], b: string[]) => a.length + b.length);
    const memo = memoizeWeak(fn);
    const [a, b] = [[1], ['x', 'y']];
    expect([memo(a, b), memo(a, b), memo(a, [])]).toEqual([3, 3, 1]);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
