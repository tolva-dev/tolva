import type { WorkItem } from '@tolva/core';

/** An item the queue started, until it finishes or passes its deadline. */
export interface Running {
  item: WorkItem;
  startedAt: number;
  deadlineAt: number;
}

/**
 * The subjects and resources held by items that have not settled, kept across passes: an item
 * reported stuck still runs in this process, so its subject and resources stay taken until it ends.
 */
export interface Reservations {
  subjects: Set<string>;
  usage: Map<string, number>;
}

export function reservations(): Reservations {
  return { subjects: new Set(), usage: new Map() };
}

/** What the queue reports while it runs: for the daemon's status and its stuck items. */
export interface QueueWatch {
  /** Milliseconds an item of the kind may run before it counts as stuck; no deadline without it. */
  deadline?(item: WorkItem): number;
  started?(item: WorkItem, startedAt: number, deadlineAt: number): void;
  /** An item ended, also one reported stuck before. */
  finished?(item: WorkItem): void;
  /** An item still running past its deadline; the queue stops waiting for it. */
  stuck?(running: Running): void;
  /** The items the pass has not started yet. */
  pending?(items: readonly WorkItem[]): void;
  now?(): number;
  /** Resolves after the delay, or early once the signal aborts. */
  sleep?(ms: number, signal: AbortSignal): Promise<void>;
}

export type RunningSet = Map<Promise<void>, Running>;

/**
 * Waits until a running item finishes or the earliest deadline passes, then stops waiting for every
 * item past its deadline: it is reported stuck, so neither the pass nor a drain waits on it, while
 * its subject and resources stay reserved until it settles.
 */
export async function waitForOne(running: RunningSet, watch: QueueWatch): Promise<void> {
  const now = watch.now ?? Date.now;
  const next = Math.min(...[...running.values()].map((each) => each.deadlineAt));
  const abort = new AbortController();
  const timer = Number.isFinite(next)
    ? [(watch.sleep ?? sleep)(Math.max(0, next - now()), abort.signal)]
    : [];
  await Promise.race([...running.keys(), ...timer]);
  abort.abort();
  [...running.values()]
    .filter((each) => each.deadlineAt <= now())
    .forEach((each) => {
      running.forEach((value, key) => value === each && running.delete(key));
      watch.stuck?.(each);
    });
}

/** Waits for every running item, giving up on those past their deadlines. */
export async function drain(running: RunningSet, watch: QueueWatch): Promise<void> {
  while (running.size > 0) await waitForOne(running, watch);
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
