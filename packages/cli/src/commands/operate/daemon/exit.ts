import { machineRepo, type DaemonExit, type EventDraft, type EventReader } from '@tolva/core';
import type { DaemonStatus } from '@tolva/runtime/daemon/status-file.ts';

/** The `daemon/exit` event draft. */
export type ExitEvent = Extract<EventDraft, { kind: 'daemon/exit' }>;

/** Pure: the `daemon/exit` event of one daemon process. */
export function exitEvent(payload: DaemonExit): ExitEvent {
  return {
    ...{ repo: machineRepo, subject: { kind: 'repository' }, version: null },
    ...{ kind: 'daemon/exit', payload },
  };
}

/** How long the last notify may take before a failing daemon exits anyway. */
export const fatalNotifyMs = 5_000;

/**
 * The daemon before this one when it died without saying so: its status was never `stopped`, its
 * pid no longer runs, and no `daemon/exit` names it. A kill, the out-of-memory killer, a Node.js
 * heap abort, and a machine that stopped all look alike from here.
 */
export function previousCrash(
  previous: DaemonStatus | undefined,
  sources: { pid: number; alive(pid: number): boolean; read: EventReader },
): DaemonExit | undefined {
  if (!previous || previous.state === 'stopped' || previous.pid === sources.pid) return undefined;
  if (sources.alive(previous.pid)) return undefined;
  const exits = sources.read({ kind: 'daemon/exit', limit: 50 });
  const told = exits.some(
    (event) =>
      event.kind === 'daemon/exit' &&
      event.payload.pid === previous.pid &&
      event.payload.startedAt === previous.startedAt,
  );
  if (told) return undefined;
  const { pid, startedAt, passes } = previous;
  return {
    reason: 'crashed',
    pid,
    startedAt,
    passes,
    message: `last heartbeat ${previous.heartbeatAt}`,
  };
}

/** Where a fatal error comes from; the process, in the daemon. */
export interface FatalSource {
  on(
    event: 'uncaughtException' | 'unhandledRejection',
    listener: (error: unknown) => void,
  ): unknown;
  off(
    event: 'uncaughtException' | 'unhandledRejection',
    listener: (error: unknown) => void,
  ): unknown;
}

/**
 * Hands an error nothing caught to `fatal` once, which records and reports it and ends the
 * process; returns how to stop watching.
 */
export function watchFatal(source: FatalSource, fatal: (error: unknown) => void): () => void {
  let seen = false;
  const listener = (error: unknown) => {
    if (seen) return;
    seen = true;
    fatal(error);
  };
  source.on('uncaughtException', listener);
  source.on('unhandledRejection', listener);
  return () => {
    source.off('uncaughtException', listener);
    source.off('unhandledRejection', listener);
  };
}

/** Pure: why a daemon that left its loop ended. */
export function stopReason(stopped: {
  once: boolean;
  signal: string | undefined;
  updating: boolean;
}): Pick<DaemonExit, 'reason' | 'signal'> {
  if (stopped.updating) return { reason: 'update' };
  if (stopped.signal) return { reason: 'signal', signal: stopped.signal };
  return { reason: stopped.once ? 'once' : 'signal' };
}

/** An error as one line. */
export function errorText(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
