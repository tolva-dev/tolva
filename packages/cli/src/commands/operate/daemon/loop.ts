import type { Triggered } from './pass.ts';
import type { Watch } from './watch.ts';

export interface LoopOptions {
  once: boolean;
  intervalMs: number;
  /** How often to poll for event triggers between sweeps; 0 relies on the sweep alone. */
  pollMs: number;
  stopping(): boolean;
  /** Waits, resolving early when a webhook delivers triggers, and false when asked to stop. */
  wait(ms: number): Promise<boolean>;
  watch: Watch;
  /** A full pass over every repository; returns the clones it read. */
  sweep(): Promise<{ slug: string; path: string }[]>;
  /** A pass over only the subjects the triggers name. */
  triggered(triggered: Triggered): Promise<unknown>;
  passed(passes: number): void;
  clock?: () => number;
}

/**
 * The daemon's loop: a periodic sweep as the fallback that recovers anything an event missed, and
 * between sweeps cheap polls whose triggers run passes over just the changed subjects. Triggers a
 * webhook delivered end the wait early and run without asking the forges. The poll before a sweep
 * only moves the cursors and drops what was received, since the sweep reads everything anyway.
 */
export async function runLoop(options: LoopOptions): Promise<number> {
  const clock = options.clock ?? Date.now;
  let passes = 0;
  const passed = () => options.passed((passes += 1));
  do {
    await options.watch.poll(options.pollMs > 0);
    options.watch.track(await options.sweep());
    passed();
    if (options.once) break;
    const due = clock() + options.intervalMs;
    while (!options.stopping() && clock() < due) {
      const step = options.pollMs > 0 ? Math.min(options.pollMs, due - clock()) : due - clock();
      const waited = clock() + step;
      if (!(await options.wait(step))) break;
      if (clock() >= due) continue;
      const triggered = await options.watch.poll(options.pollMs > 0 && clock() >= waited);
      if (triggered.size === 0) continue;
      await options.triggered(triggered);
      passed();
    }
  } while (!options.stopping());
  return passes;
}
