import { describe, expect, it } from 'vitest';
import { serialized, singleFlight } from './mutex.ts';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('serialized', () => {
  it('runs calls with one key one after another, even after a failure', async () => {
    const log: string[] = [];
    const step = (name: string, fail = false) =>
      serialized('k', async () => {
        log.push(`start ${name}`);
        await pause(5);
        log.push(`end ${name}`);
        if (fail) throw new Error(name);
      });
    const runs = [step('a', true), step('b')];
    await expect(runs[0]).rejects.toThrow('a');
    await runs[1];
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
  });
});

describe('singleFlight', () => {
  it('joins a call in flight and starts afresh once it settled', async () => {
    let made = 0;
    const make = () => singleFlight('k', async () => (await pause(5), (made += 1)));
    expect(await Promise.all([make(), make()])).toEqual([1, 1]);
    expect(await make()).toBe(2);
  });
});
