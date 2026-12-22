import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { WorkKind, WorkSubject } from '@tolva/core';
import type { ForgeQuota } from '@tolva/forge';
import { writeFileAtomic } from '../storage/atomic.ts';

/** A work item as the status shows it. */
export interface StatusItem {
  repo: string;
  kind: WorkKind;
  subject: WorkSubject;
  version: string;
}

export interface RunningItem extends StatusItem {
  startedAt: string;
  deadlineAt: string | null;
}

export interface LimitedItem extends StatusItem {
  reason: string;
  until?: string | undefined;
}

/** What the daemon writes on every change and heartbeat, for `operate:status` and the web UI. */
export interface DaemonStatus {
  pid: number;
  startedAt: string;
  heartbeatAt: string;
  state: 'running' | 'draining' | 'stopped';
  loops: string[];
  jobs: number;
  intervalMs: number;
  pollMs: number;
  passes: number;
  lastPassAt: string | null;
  errors: number;
  queue: StatusItem[];
  running: RunningItem[];
  /** Items reported past their deadline that have not finished yet, newest first. */
  stuck: RunningItem[];
  limited: LimitedItem[];
  quotas: ForgeQuota[];
  /** The service manager that restarts the daemon when it fails; null when none does. */
  supervisor?: Supervisor | null;
  /** The commit or version a self-update drains for, while it does. */
  updating?: string;
}

/** The user service managers `operate:daemon --install-service` writes a unit for. */
export const supervisors = ['systemd', 'launchd'] as const;

export type Supervisor = (typeof supervisors)[number];

/** `$TOLVA_DAEMON_STATUS`, else `daemon.json` beside the run log's default place. */
export function daemonStatusPath(env: Record<string, string | undefined>, home: string): string {
  return (
    env.TOLVA_DAEMON_STATUS ??
    join(env.XDG_STATE_HOME ?? join(home, '.local', 'state'), 'tolva', 'daemon.json')
  );
}

/** Replaces the file in one rename, so a reader never sees half of it. */
export async function writeDaemonStatus(path: string, status: DaemonStatus): Promise<void> {
  await writeFileAtomic(path, `${JSON.stringify(status, null, 2)}\n`);
}

/** The status the daemon last wrote; undefined when none ever ran or the file is unreadable. */
export async function readDaemonStatus(path: string): Promise<DaemonStatus | undefined> {
  return readFile(path, 'utf8').then(
    (text) => JSON.parse(text) as DaemonStatus,
    () => undefined,
  );
}
