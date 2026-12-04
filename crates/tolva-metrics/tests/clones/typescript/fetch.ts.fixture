import type { RetryOptions } from './retry.ts';

export async function fetchWithRetry<T>(run: () => Promise<T>, options: RetryOptions): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= options.attempts; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, options.delayMs * attempt));
    }
  }
  throw new Error(`gave up after ${options.attempts} attempts: ${String(lastError)}`);
}

export const once = <T>(run: () => Promise<T>) => fetchWithRetry(run, { attempts: 1, delayMs: 0 });
