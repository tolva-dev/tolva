import { describe, expect, it, vi } from 'vitest';
import type { Bundle } from '../../../runtime/measure/bundle.ts';
import { awaitedBundle, type BaseRun, type Clock } from './base-bundle.ts';

const bundle = { manifest: { commit: 'b' } } as unknown as Bundle;

/** A clock that advances only when slept on. */
function fakeClock(): Clock {
  let now = 0;
  return { now: () => now, sleep: async (ms) => void (now += ms) };
}

/** A base run that uploads its bundle after `uploadAfter` polls and finishes after `finishAfter`. */
function baseRun(uploadAfter: number, finishAfter: number): BaseRun {
  let polls = 0;
  return {
    running: vi.fn(async () => polls < finishAfter),
    find: vi.fn(async () => (polls++ >= uploadAfter ? bundle : undefined)),
  };
}

describe('awaitedBundle', () => {
  it.each([
    ['found at once', baseRun(0, 0), 900, { source: 'bundle', waited: 0 }],
    ['found after its run uploads it', baseRun(3, 4), 900, { source: 'bundle', waited: 45 }],
    [
      'never recorded',
      baseRun(Infinity, 0),
      900,
      { source: 'none', reason: 'not-recorded', waited: 0 },
    ],
    [
      'run finished without one',
      baseRun(Infinity, 2),
      900,
      { source: 'none', reason: 'not-recorded', waited: 30 },
    ],
    [
      'run outlasts the wait',
      baseRun(Infinity, Infinity),
      40,
      { source: 'none', reason: 'timed-out', waited: 40 },
    ],
    [
      'no wait allowed',
      baseRun(Infinity, Infinity),
      0,
      { source: 'none', reason: 'timed-out', waited: 0 },
    ],
  ])('%s', async (_, run, wait, baseline) => {
    const result = await awaitedBundle(run, wait, fakeClock());
    expect(result.baseline).toEqual(baseline);
    expect(result.bundle).toBe(baseline.source === 'bundle' ? bundle : undefined);
  });

  it('looks for the bundle after asking whether the run is done, so a run ending between is not missed', async () => {
    let done = false;
    const run: BaseRun = {
      running: async () => !done,
      find: async () => (done ? bundle : ((done = true), undefined)),
    };
    const result = await awaitedBundle(run, 900, fakeClock());
    expect(result.baseline).toEqual({ source: 'bundle', waited: 15 });
  });
});
