const tails = new Map<string, Promise<unknown>>();

/**
 * Runs `use` once every earlier call with the same key has settled, so callers in this process
 * take turns; a lock file then orders them against other processes.
 */
export function serialized<T>(key: string, use: () => Promise<T>): Promise<T> {
  const previous = tails.get(key) ?? Promise.resolve();
  const run = previous.then(use, use);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  tails.set(key, tail);
  void tail.then(() => tails.get(key) === tail && tails.delete(key));
  return run;
}

const flights = new Map<string, Promise<unknown>>();

/** Joins a call already in flight with the same key instead of starting another one. */
export function singleFlight<T>(key: string, make: () => Promise<T>): Promise<T> {
  const existing = flights.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const made = make().finally(() => flights.delete(key));
  flights.set(key, made);
  return made;
}
