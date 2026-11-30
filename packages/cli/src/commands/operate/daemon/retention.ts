import type { Pruned } from '../../../runtime/history/run-log-retention.ts';
import type { RunLog } from '../../../runtime/history/run-log.ts';

export const defaultRetentionDays = 90;
const day = 86_400_000;

/** Prunes the run log when due: the first call, then once a day; reports what shrank. */
export function retention(
  runLog: Pick<RunLog, 'prune'>,
  days: number = defaultRetentionDays,
  now: () => Date = () => new Date(),
): () => Record<string, unknown> | undefined {
  let last: number | undefined;
  return () => {
    const at = now().getTime();
    if (last !== undefined && at - last < day) return undefined;
    last = at;
    try {
      const pruned = runLog.prune(new Date(at - days * day).toISOString());
      return shrank(pruned) ? { event: 'pruned', ...pruned } : undefined;
    } catch (error) {
      return { event: 'error', message: `run log: pruning failed: ${String(error)}` };
    }
  };
}

function shrank({ envelopes, snapshots, legacyDropped }: Pruned): boolean {
  return envelopes > 0 || snapshots > 0 || legacyDropped;
}
