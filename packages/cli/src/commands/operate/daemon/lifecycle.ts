import type { DaemonExit, EventDraft, EventReader } from '@tolva/core';
import type { DaemonStatus } from '@tolva/runtime/daemon/status-file.ts';
import {
  errorText,
  exitEvent,
  fatalNotifyMs,
  previousCrash,
  stopReason,
  watchFatal,
  type FatalSource,
} from './exit.ts';
import { applyUpdate, selfUpdate, type SelfUpdate } from './update/self-update.ts';
import type { FindUpdate } from './update/update.ts';

export interface LifecycleSources {
  pid: number;
  once: boolean;
  /** The status the daemon before this one left; read before this one writes its own. */
  previous: DaemonStatus | undefined;
  /** With `--self-update`: how to find updates, or why there are none to find. */
  findUpdate?: (() => Promise<FindUpdate | string>) | undefined;
  read: EventReader;
  record(draft: EventDraft): void;
  log(event: Record<string, unknown>): void;
  alive(pid: number): boolean;
  drain(to: string): void;
  signal(): string | undefined;
  /** Sends what waits for the owner now, such as this daemon's failure. */
  notify(): Promise<unknown>;
  fatal: FatalSource;
  exit(code: number): void;
  status(): Pick<DaemonStatus, 'startedAt' | 'passes'>;
  now(): number;
}

export interface Lifecycle {
  /** Before each sweep: looks for newer code and drains for it. */
  check(): Promise<void>;
  /** Once the loop ended: applies a pending update and records why the daemon exits. */
  finish(): Promise<DaemonExit>;
  /** Stops watching for fatal errors, as `finish` does; for a loop that threw. */
  dispose(): void;
}

/**
 * The daemon's start and end: it records the daemon before it that died unseen, a fatal error of
 * its own (then exits), its self-updates, and a `daemon/exit` with the reason it stops.
 */
export async function daemonLifecycle(sources: LifecycleSources): Promise<Lifecycle> {
  const tell = (exit: DaemonExit) => {
    sources.record(exitEvent(exit));
    sources.log({ event: 'exit', ...exit });
  };
  const crash = previousCrash(sources.previous, sources);
  if (crash) tell(crash);
  const unwatch = watchFatal(sources.fatal, (error) => {
    tell({ reason: 'error', pid: sources.pid, ...sources.status(), message: errorText(error) });
    const end = () => sources.exit(1);
    setTimeout(end, fatalNotifyMs).unref();
    void sources.notify().finally(end);
  });
  const update = await updater(sources);
  return {
    check: async () => update?.check(),
    dispose: unwatch,
    finish: async () => {
      unwatch();
      const pending = update?.pending();
      const applied = pending ? await applyUpdate(pending) : {};
      const why = stopReason({ once: sources.once, signal: sources.signal(), updating: !!pending });
      const exit = { ...why, pid: sources.pid, ...sources.status(), ...applied };
      tell(exit);
      return exit;
    },
  };
}

async function updater(sources: LifecycleSources): Promise<SelfUpdate | undefined> {
  if (!sources.findUpdate || sources.once) return undefined;
  const find = await sources
    .findUpdate()
    .catch((error: unknown) => `self-update: ${errorText(error)}`);
  if (typeof find === 'string') {
    sources.log({ event: 'update', skipped: find });
    return undefined;
  }
  return selfUpdate({ ...sources, find });
}
