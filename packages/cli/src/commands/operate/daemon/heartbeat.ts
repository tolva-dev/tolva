import type { DaemonStatus } from '../../../runtime/daemon/status-file.ts';
import type { StatusTracker } from './status.ts';

export interface Heartbeat {
  /** Writes the status now, after any write in progress. */
  flush(): Promise<void>;
  /** Stops the timer and writes the final status. */
  stop(final: Partial<DaemonStatus>): Promise<void>;
}

/**
 * Writes the daemon's status on every change and every `everyMs`, one write at a time; a change
 * while a write waits joins it. A failed write is reported and retried by the next beat.
 */
export function startHeartbeat(
  tracker: StatusTracker,
  write: (status: DaemonStatus) => Promise<void>,
  options: { everyMs: number; failed(message: string): void },
): Heartbeat {
  let chain = Promise.resolve();
  let queued = false;
  const flush = () => {
    if (queued) return chain;
    queued = true;
    chain = chain
      .then(() => {
        queued = false;
        return write(tracker.snapshot());
      })
      .catch((error: unknown) =>
        options.failed(error instanceof Error ? error.message : String(error)),
      );
    return chain;
  };
  tracker.onChange(() => void flush());
  const timer = setInterval(() => void flush(), options.everyMs);
  timer.unref();
  void flush();
  return {
    flush,
    stop: async (final) => {
      clearInterval(timer);
      tracker.update(final);
      await flush();
    },
  };
}
