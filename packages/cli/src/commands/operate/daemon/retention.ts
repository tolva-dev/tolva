import { defaultRetentionDays, type Pruned } from '../../../runtime/history/run-log-retention.ts';
import type { RunLog } from '../../../runtime/history/run-log.ts';

const day = 86_400_000;

/** What retention shrinks: the run log; recordings are pruned with the other stores. */
export type Retained = Pick<RunLog, 'prune'>;

/** Prunes the run log when due: the first call, then once a day; reports what shrank. */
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
      return shrank(pruned) ? { event: 'pruned', ...pruned } : undefined;
    } catch (error) {
      return { event: 'error', message: `run log: pruning failed: ${String(error)}` };
    }
  };
}

function shrank({ envelopes, snapshots, legacyDropped }: Pruned): boolean {
  return envelopes > 0 || snapshots > 0 || legacyDropped;
}
