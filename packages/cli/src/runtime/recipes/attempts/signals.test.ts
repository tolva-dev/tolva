import { describe, expect, it } from 'vitest';
import { newSignalCounter, type SignalProbe } from './signals.ts';

const trees: Record<string, string[]> = {
  work: ['a', 'b'],
  same: ['a', 'b'],
  worse: ['a', 'b', 'c', 'd'],
  better: ['a'],
};
const probe: SignalProbe = async (path) => {
  const found = trees[path];
  if (!found) throw new Error(`no tree ${path}`);
  return found;
};

describe('newSignalCounter', () => {
  it.each([
    ['same', 0],
    ['worse', 2],
    ['better', 0],
    ['missing', 0],
  ])('counts the new signals of %s as %d', async (tree, count) => {
    expect(await newSignalCounter(probe, 'work')(tree)).toBe(count);
  });

  it('measures the reference once, and nothing without a probe', async () => {
    const measured: string[] = [];
    const count = newSignalCounter(async (path) => (measured.push(path), probe(path)), 'work');
    await count('same');
    await count('worse');
    expect(measured).toEqual(['work', 'same', 'worse']);
    expect(await newSignalCounter(undefined, 'work')('worse')).toBe(0);
  });

  it('counts 0 when the reference cannot be measured', async () => {
    expect(await newSignalCounter(probe, 'missing')('worse')).toBe(0);
  });
});
