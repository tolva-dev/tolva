import { workSubjectText, type WorkItem, type WorkKind } from '@tolva/core';
import { admits, type Limits } from './limits.ts';

export interface QueueOptions {
  limits: Limits;
  claims(item: WorkItem): string[];
  /** Runs one item and records its own errors; never rejects. */
  run(item: WorkItem): Promise<void>;
  stopping(): boolean;
  /** Why an item may not start at all (`limited`); it is skipped for this pass. */
  admit?(item: WorkItem): string | undefined;
}

/**
 * Items of one subject keep the loop order: Land reads the review status and Learn and Improve the
 * record, so a later loop waits for an earlier one on the same subject.
 */
const sequence: readonly WorkKind[] = ['record', 'review', 'revise', 'merge', 'learn', 'improve'];

/**
 * Runs the ordered items: each one the order reaches whose subject is free and whose resources are
 * under their limits starts at once; the rest wait for a running item to finish. Stops starting new
 * items once stopping, and drains the running ones.
 */
export async function runQueue(ordered: readonly WorkItem[], options: QueueOptions): Promise<void> {
  const state: QueueState = { pending: [...ordered], running: new Set(), usage: new Map() };
  const subjects = new Set<string>();
  while (state.pending.length > 0 && !options.stopping()) {
    const next = state.pending.find((item) => startable(item, state, subjects, options));
    if (next && options.admit?.(next) !== undefined) skip(next, state);
    else if (next) start(next, state, subjects, options);
    else if (state.running.size > 0) await Promise.race(state.running);
    else break;
  }
  await Promise.all(state.running);
}

interface QueueState {
  pending: WorkItem[];
  running: Set<Promise<void>>;
  usage: Map<string, number>;
}

function startable(
  item: WorkItem,
  state: QueueState,
  subjects: Set<string>,
  options: QueueOptions,
) {
  const subject = subjectOf(item);
  if (subjects.has(subject)) return false;
  const earlier = state.pending.some(
    (other) => subjectOf(other) === subject && stepOf(other) < stepOf(item),
  );
  return !earlier && admits(options.claims(item), state.usage, options.limits);
}

function skip(item: WorkItem, state: QueueState) {
  state.pending.splice(state.pending.indexOf(item), 1);
}

function start(item: WorkItem, state: QueueState, subjects: Set<string>, options: QueueOptions) {
  const claims = options.claims(item);
  const subject = subjectOf(item);
  state.pending.splice(state.pending.indexOf(item), 1);
  subjects.add(subject);
  claims.forEach((key) => state.usage.set(key, (state.usage.get(key) ?? 0) + 1));
  const done: Promise<void> = options.run(item).finally(() => {
    subjects.delete(subject);
    claims.forEach((key) => state.usage.set(key, (state.usage.get(key) ?? 1) - 1));
    state.running.delete(done);
  });
  state.running.add(done);
}

function subjectOf(item: WorkItem): string {
  return workSubjectText(item.repo, item.subject);
}

function stepOf(item: WorkItem): number {
  const index = sequence.indexOf(item.kind);
  return index === -1 ? sequence.length : index;
}
