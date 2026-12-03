import { workSubjectText, type WorkItem, type WorkKind } from '@tolva/core';
import { admits, type Limits } from './limits.ts';
import {
  drain,
  reservations,
  waitForOne,
  type QueueWatch,
  type Reservations,
  type RunningSet,
} from './running.ts';

export interface QueueOptions {
  limits: Limits;
  claims(item: WorkItem): string[];
  /** Runs one item and records its own errors; never rejects. */
  run(item: WorkItem): Promise<void>;
  stopping(): boolean;
  /** Why an item may not start at all (`limited`); it is skipped for this pass. */
  admit?(item: WorkItem): string | undefined;
  /** Deadlines, stuck items, and what runs, for the daemon's status. */
  watch?: QueueWatch;
  /** What unsettled items of earlier passes still hold; the daemon keeps one across passes. */
  reserved?: Reservations;
}

/**
 * Items of one subject keep the loop order: Land reads the review status and Learn and Improve the
 * record, so a later loop waits for an earlier one on the same subject.
 */
const sequence: readonly WorkKind[] = ['record', 'review', 'revise', 'merge', 'learn', 'improve'];

/**
 * Runs the ordered items: each one the order reaches whose subject is free and whose resources are
 * under their limits starts at once; the rest wait for a running item to finish. Stops starting new
 * items once stopping, and drains the running ones; an item past its deadline is not waited for,
 * but keeps its subject and resources until it settles.
 */
export async function runQueue(ordered: readonly WorkItem[], options: QueueOptions): Promise<void> {
  const state: QueueState = {
    pending: [...ordered],
    running: new Map(),
    ...(options.reserved ?? reservations()),
  };
  const watch = options.watch ?? {};
  while (state.pending.length > 0 && !options.stopping()) {
    watch.pending?.(state.pending);
    const next = state.pending.find((item) => startable(item, state, options));
    if (next && options.admit?.(next) !== undefined) skip(next, state);
    else if (next) start(next, state, options);
    else if (state.running.size > 0) await waitForOne(state.running, watch);
    else break;
  }
  watch.pending?.([]);
  await drain(state.running, watch);
}

interface QueueState extends Reservations {
  pending: WorkItem[];
  running: RunningSet;
}

function startable(item: WorkItem, state: QueueState, options: QueueOptions) {
  const subject = subjectOf(item);
  if (state.subjects.has(subject)) return false;
  const earlier = state.pending.some(
    (other) => subjectOf(other) === subject && stepOf(other) < stepOf(item),
  );
  return !earlier && admits(options.claims(item), state.usage, options.limits);
}

function skip(item: WorkItem, state: QueueState) {
  state.pending.splice(state.pending.indexOf(item), 1);
}

function start(item: WorkItem, state: QueueState, options: QueueOptions) {
  const claims = options.claims(item);
  const subject = subjectOf(item);
  const watch = options.watch ?? {};
  state.pending.splice(state.pending.indexOf(item), 1);
  state.subjects.add(subject);
  claims.forEach((key) => state.usage.set(key, (state.usage.get(key) ?? 0) + 1));
  const startedAt = (watch.now ?? Date.now)();
  const deadlineAt = startedAt + (watch.deadline?.(item) ?? Number.POSITIVE_INFINITY);
  const done: Promise<void> = options.run(item).finally(() => {
    state.subjects.delete(subject);
    claims.forEach((key) => state.usage.set(key, (state.usage.get(key) ?? 1) - 1));
    state.running.delete(done);
    watch.finished?.(item);
  });
  state.running.set(done, { item, startedAt, deadlineAt });
  watch.started?.(item, startedAt, deadlineAt);
}

function subjectOf(item: WorkItem): string {
  return workSubjectText(item.repo, item.subject);
}

function stepOf(item: WorkItem): number {
  const index = sequence.indexOf(item.kind);
  return index === -1 ? sequence.length : index;
}
