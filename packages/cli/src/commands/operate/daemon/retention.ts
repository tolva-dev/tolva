import type { Pruned } from '../../../runtime/history/run-log-retention.ts';
import type { RunLog } from '../../../runtime/history/run-log.ts';

export const defaultRetentionDays = 90;
const day = 86_400_000;

/** What retention shrinks: the run log, and the recordings kept with its results. */
export type Retained = Pick<RunLog, 'prune'> & { recordings?: (before: number) => number };

/** Prunes the run log and the recordings when due: the first call, then once a day; reports what shrank. */
export function retention(
  runLog: Retained,
  days: number = defaultRetentionDays,
  now: () => Date = () => new Date(),
): () => Record<string, unknown> | undefined {
  let last: number | undefined;
  return () => {
    const at = now().getTime();
    if (last !== undefined && at - last < day) return undefined;
    last = at;
    try {
      const before = at - days * day;
      const pruned = runLog.prune(new Date(before).toISOString());
      const recordings = runLog.recordings?.(before) ?? 0;
      const kept = recordings > 0 ? { recordings } : {};
      return shrank(pruned) || recordings > 0 ? { event: 'pruned', ...pruned, ...kept } : undefined;
    } catch (error) {
      return { event: 'error', message: `run log: pruning failed: ${String(error)}` };
    }
  };
}

function shrank({ envelopes, snapshots, legacyDropped }: Pruned): boolean {
  return envelopes > 0 || snapshots > 0 || legacyDropped;
}
