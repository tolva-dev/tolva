import { afterEach, describe, expect, it } from 'vitest';
import { stopSignal } from './stop.ts';

describe('stopSignal', () => {
  const signals: ReturnType<typeof stopSignal>[] = [];
  const signal = () => {
    const made = stopSignal();
    signals.push(made);
    return made;
  };
  afterEach(() => signals.splice(0).forEach((each) => each.dispose()));

  it('ends a running wait early when nudged, as if its time were up', async () => {
    const { wait, nudge } = signal();
    const waited = wait(60_000);
    nudge();
    expect(await waited).toBe(true);
  });

  it('ends the next wait at once when nudged between waits, once', async () => {
    const { wait, nudge } = signal();
    nudge();
    expect(await wait(60_000)).toBe(true);
    expect(await wait(1)).toBe(true);
  });
});
