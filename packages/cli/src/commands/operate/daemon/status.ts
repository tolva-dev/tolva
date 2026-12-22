import { quotaReason, workSubjectText, type WorkItem } from '@tolva/core';
import type {
  DaemonStatus,
  LimitedItem,
  RunningItem,
  StatusItem,
} from '@tolva/runtime/daemon/status-file.ts';
import type { RepoAdmission } from './admission.ts';
import type { ForgeQuota } from '@tolva/forge';
import type { Admit } from './admit.ts';
import type { QueueWatch, Running } from './running.ts';

/** What stays fixed for the daemon's life. */
export type StatusSettings = Pick<
  DaemonStatus,
  'pid' | 'loops' | 'jobs' | 'intervalMs' | 'pollMs' | 'supervisor'
>;

/** The daemon's live status: what runs, waits, and is held back, and what the last pass did. */
export interface StatusTracker {
  snapshot(): DaemonStatus;
  /** Watches a pass's queue; `changed` is told after every start, finish, and stuck item. */
  watch(base: QueueWatch): QueueWatch;
  /** Admission that also remembers which items it holds back, and why. */
  admitting(admit: Admit): Admit;
  update(fields: Partial<DaemonStatus>): void;
  onChange(listener: () => void): void;
}

/** Where the live parts of the status come from. */
export interface StatusSources {
  now(): Date;
  /** One quota per forge credential the daemon has used. */
  quotas?(): ForgeQuota[];
  /** Whether the daemon was asked to stop and is draining. */
  stopping?(): boolean;
}

export function statusTracker(settings: StatusSettings, sources: StatusSources): StatusTracker {
  const { now } = sources;
  const at = now().toISOString();
  const state: DaemonStatus = {
    ...{ ...settings, startedAt: at, heartbeatAt: at, state: 'running' },
    ...{ passes: 0, lastPassAt: null, errors: 0, queue: [], running: [], stuck: [] },
    ...{ limited: [], quotas: [] },
  };
  const running = new Map<string, RunningItem>();
  const stuck = new Map<string, RunningItem>();
  const limited = new Map<string, LimitedItem>();
  const listeners: (() => void)[] = [];
  const changed = () => listeners.forEach((listener) => listener());
  return {
    snapshot: () => ({
      ...state,
      ...(state.state === 'running' && sources.stopping?.() && { state: 'draining' as const }),
      heartbeatAt: now().toISOString(),
      quotas: sources.quotas?.() ?? state.quotas,
      running: [...running.values()],
      stuck: [...stuck.values()].toReversed(),
      limited: [...limited.values()],
    }),
    watch: (base) => ({
      ...base,
      started: (item, startedAt, deadlineAt) => {
        running.set(keyOf(item), runningItem(item, startedAt, deadlineAt));
        changed();
      },
      finished: (item) => {
        running.delete(keyOf(item));
        stuck.delete(keyOf(item));
        changed();
      },
      stuck: (each: Running) => {
        running.delete(keyOf(each.item));
        stuck.set(keyOf(each.item), runningItem(each.item, each.startedAt, each.deadlineAt));
        base.stuck?.(each);
        changed();
      },
      pending: (items) => void (state.queue = items.map(statusItem)),
    }),
    admitting: (admit) => (item, repo) => {
      const reason = admit(item, repo);
      if (reason === undefined) limited.delete(keyOf(item));
      else limited.set(keyOf(item), { ...statusItem(item), reason, ...untilOf(reason, repo) });
      return reason;
    },
    update: (fields) => {
      Object.assign(state, fields);
      changed();
    },
    onChange: (listener) => void listeners.push(listener),
  };
}

function untilOf(reason: string, repo: RepoAdmission) {
  return reason === quotaReason && repo.quota ? { until: repo.quota.resetAt } : {};
}

function statusItem(item: WorkItem): StatusItem {
  return { repo: item.repo, kind: item.kind, subject: item.subject, version: item.version };
}

function runningItem(item: WorkItem, startedAt: number, deadlineAt: number): RunningItem {
  const deadline = Number.isFinite(deadlineAt) ? new Date(deadlineAt).toISOString() : null;
  return {
    ...statusItem(item),
    startedAt: new Date(startedAt).toISOString(),
    deadlineAt: deadline,
  };
}

function keyOf(item: WorkItem): string {
  return `${item.kind} ${workSubjectText(item.repo, item.subject)}`;
}
