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
    ['missing', undefined],
  ])('counts the new signals of %s as %s', async (tree, count) => {
    expect(await newSignalCounter(probe, 'work')(tree)).toBe(count);
  });

  it('measures the reference once, and nothing without a probe', async () => {
    const measured: string[] = [];
    const count = newSignalCounter(async (path) => (measured.push(path), probe(path)), 'work');
    await count('same');
    await count('worse');
    expect(measured).toEqual(['work', 'same', 'worse']);
    expect(await newSignalCounter(undefined, 'work')('worse')).toBeUndefined();
  });

  it('leaves the count missing, not 0, when the reference cannot be measured', async () => {
    expect(await newSignalCounter(probe, 'missing')('worse')).toBeUndefined();
  });
});
