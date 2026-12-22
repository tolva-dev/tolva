import type { Fetch } from './http.ts';

export interface RetryOptions {
  /** The longest wait honored; a forge asking for longer fails the request instead. */
  maxWaitMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const defaultMaxWaitMs = 60_000;

/**
 * Wraps fetch so a request the forge throttled (429, or 403 with `Retry-After` or an exhausted
 * rate limit) is asked once more after the wait it names, when that wait is short enough.
 */
export function retryingFetch(fetch: Fetch, options: RetryOptions = {}): Fetch {
  const { maxWaitMs = defaultMaxWaitMs, now = Date.now } = options;
  const sleep = options.sleep ?? ((ms: number) => new Promise((done) => setTimeout(done, ms)));
  return async (url, init) => {
    const response = await fetch(url, init);
    const wait = throttledFor(response, now());
    if (wait === undefined || wait > maxWaitMs) return response;
    await sleep(wait);
    return fetch(url, init);
  };
}

/** How long the forge asks to wait before retrying, or undefined when it did not throttle. */
export function throttledFor(response: Response, now: number): number | undefined {
  if (response.status !== 429 && response.status !== 403) return undefined;
  const header = (name: string) => response.headers?.get?.(name) ?? null;
  const after = header('retry-after');
  if (after !== null) return retryAfterMs(after, now);
  const remaining = header('x-ratelimit-remaining') ?? header('ratelimit-remaining');
  const reset = Number(header('x-ratelimit-reset') ?? header('ratelimit-reset'));
  if (remaining !== '0' || !Number.isFinite(reset)) return undefined;
  return Math.max(0, reset * 1000 - now);
}

function retryAfterMs(value: string, now: number): number | undefined {
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}
