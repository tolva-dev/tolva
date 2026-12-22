import type { DaemonExit, EventReader } from '@tolva/core';
import { errorText } from '../exit.ts';
import type { FindUpdate, Update } from './update.ts';

/** How often the daemon looks for newer code of its own, at most. */
export const selfUpdateCheckMs = 15 * 60_000;

export interface SelfUpdateDependencies {
  find: FindUpdate;
  /** The run log, for updates that failed before and are not tried again. */
  read: EventReader;
  now(): number;
  log(event: Record<string, unknown>): void;
  /** Drains the daemon for `to`: nothing new starts, and the loop ends once running work settles. */
  drain(to: string): void;
}

export interface SelfUpdate {
  /** Before a sweep: looks for an update when due, and drains the daemon for one it may take. */
  check(): Promise<void>;
  /** The update the daemon drains for; none until one is found. */
  pending(): Update | undefined;
}

/** `--self-update`: finds newer code of the daemon's own and drains for it, never mid-run. */
export function selfUpdate(deps: SelfUpdateDependencies): SelfUpdate {
  let last: number | undefined;
  let pending: Update | undefined;
  let skipped: string | undefined;
  const found = (update: Update | string | undefined) => {
    if (typeof update === 'string') {
      if (update !== skipped) deps.log({ event: 'update', skipped: update });
      skipped = update;
    } else if (update && !failedBefore(deps.read, update.to)) {
      pending = update;
      deps.log({ event: 'update', from: update.from, to: update.to, draining: true });
      deps.drain(update.to);
    }
  };
  return {
    pending: () => pending,
    check: async () => {
      const at = deps.now();
      if (pending || (last !== undefined && at - last < selfUpdateCheckMs)) return;
      last = at;
      const update = await deps.find().catch((error: unknown) => {
        deps.log({ event: 'error', message: `self-update: ${errorText(error)}` });
        return undefined;
      });
      found(update);
    },
  };
}

/** Applies the update, reporting how it went instead of throwing; a failure keeps the old code. */
export async function applyUpdate(update: Update): Promise<Pick<DaemonExit, 'update' | 'message'>> {
  const { from, to } = update;
  try {
    await update.apply();
    return { update: { from, to, outcome: 'applied' } };
  } catch (error) {
    return { update: { from, to, outcome: 'failed' }, message: errorText(error) };
  }
}

function failedBefore(read: EventReader, to: string): boolean {
  return read({ kind: 'daemon/exit', limit: 50 }).some(
    (event) =>
      event.kind === 'daemon/exit' &&
      event.payload.update?.to === to &&
      event.payload.update.outcome === 'failed',
  );
}
