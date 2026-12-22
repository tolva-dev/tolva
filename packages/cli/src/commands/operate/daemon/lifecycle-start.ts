import type { EventDraft, EventReader } from '@tolva/core';
import type { CommandContext, ExitCode } from '@tolva/runtime/cli/command.ts';
import type { stopSignal } from '@tolva/runtime/cli/stop.ts';
import { processAlive } from '@tolva/runtime/daemon/process.ts';
import type { DaemonStatus } from '@tolva/runtime/daemon/status-file.ts';
import type { Registry } from '@tolva/runtime/registry.ts';
import type { FatalSource } from './exit.ts';
import { daemonLifecycle, type Lifecycle } from './lifecycle.ts';
import type { StatusTracker } from './status.ts';
import type { RestartPlan } from './update/relaunch.ts';
import type { FindUpdate } from './update/update.ts';

/** What the daemon's start and end depend on; the defaults run the real process. */
export interface LifecycleDependencies {
  /** With `--self-update`: how the daemon finds newer code of its own, or why it cannot. */
  findUpdate?(ctx: CommandContext, registry: Registry): Promise<FindUpdate | string>;
  /** Starts the daemon again after a self-update; the exit code the process ends with. */
  relaunch?(plan: RestartPlan): ExitCode;
  /** Where errors nothing caught come from, and how the process ends after one. */
  fatal?: FatalSource & { exit(code: number): void };
}

export interface LifecycleParts {
  previous: DaemonStatus | undefined;
  read: EventReader;
  record(draft: EventDraft): void;
  log(event: Record<string, unknown>): void;
  stop: ReturnType<typeof stopSignal>;
  tracker: StatusTracker;
  notify(): Promise<unknown>;
}

const unwatched: FatalSource = { on: () => undefined, off: () => undefined };

/** The daemon's lifecycle for this invocation: `--self-update` and `--once` from its options. */
export function startLifecycle(
  ctx: CommandContext,
  registry: Registry,
  { fatal, findUpdate }: LifecycleDependencies,
  parts: LifecycleParts,
): Promise<Lifecycle> {
  const updating = ctx.values['self-update'] === true && findUpdate;
  return daemonLifecycle({
    ...{ ...parts, pid: process.pid, once: Boolean(ctx.values.once), alive: processAlive },
    ...{ signal: parts.stop.signal, now: Date.now, fatal: fatal ?? unwatched },
    ...(updating && { findUpdate: () => updating(ctx, registry) }),
    drain: (to) => {
      parts.tracker.update({ updating: to });
      parts.stop.stop();
    },
    exit: (code) => fatal?.exit(code),
    status: () => {
      const { startedAt, passes } = parts.tracker.snapshot();
      return { startedAt, passes };
    },
  });
}
