import type { ChangeTrigger } from '@tolva/forge';
import type { LoopOptions } from './loop.ts';
import type { Triggered } from './pass.ts';

interface FakeLoop {
  once?: boolean;
  intervalMs?: number;
  pollMs?: number;
  /** Which polls, counted from 1, find a trigger. */
  triggersAt?: number[];
  stopAfterSweeps?: number;
}

const trigger: ChangeTrigger = { kind: 'checks-completed', number: 1 };

/** A loop on a fake clock that waiting advances, counting what it did. */
export function loopOf(fake: FakeLoop) {
  let now = 0;
  const state = { sweeps: 0, polls: 0, waits: [] as number[], triggered: [] as Triggered[] };
  const options: LoopOptions = {
    once: fake.once ?? false,
    intervalMs: fake.intervalMs ?? 300,
    pollMs: fake.pollMs ?? 0,
    clock: () => now,
    stopping: () => state.sweeps >= (fake.stopAfterSweeps ?? 1),
    wait: async (ms) => {
      state.waits.push(ms);
      now += ms;
      return true;
    },
    watch: {
      track: () => undefined,
      comments: () => [],
      receive: () => true,
      poll: async (ask = true) => {
        if (!ask) return new Map();
        state.polls += 1;
        const found = fake.triggersAt?.includes(state.polls) ?? false;
        return new Map(found ? [['o/r', [trigger]]] : []);
      },
    },
    sweep: async () => {
      state.sweeps += 1;
      return [{ slug: 'o/r', path: '/clones/o/r' }];
    },
    triggered: async (triggered) => state.triggered.push(triggered),
    passed: () => undefined,
  };
  return Object.assign(state, { options });
}
