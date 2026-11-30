import { createHash } from 'node:crypto';
import { expectedStaleness, type Observed } from '../flow/reconcile.ts';
import { unguardedKinds, type Write } from './write.ts';

/** What the writer re-read about a subject just before performing. */
export interface WriteObserved extends Observed {
  /** The digest of the subject's current body, from `revisionOf`. */
  revision?: string;
  body?: string;
  title?: string;
  open?: boolean;
}

/** A digest of a body tolva read, to notice that someone edited it since. */
export function revisionOf(body: string): string {
  return createHash('sha256').update(body).digest('hex').slice(0, 16);
}

/**
 * The first expected fact the observation contradicts, or undefined when the write may go
 * ahead. `ref` is not compared here: the push passes it to the forge as a lease.
 */
export function writeStaleness(write: Write, observed: WriteObserved): string | undefined {
  const { revision, ...expected } = write.expected;
  const moved = expectedStaleness(expected, observed);
  if (moved) return moved;
  if (revision !== undefined && observed.revision !== revision) return 'the body was edited';
  return undefined;
}

/** Whether the write names no fact it depends on although its kind needs one. */
export function unguarded(write: Write): boolean {
  if (unguardedKinds.includes(write.kind)) return false;
  return Object.values(write.expected).every((value) => value === undefined);
}

/** Whether the write needs a re-read of its subject before it is performed. */
export function needsObservation(write: Write): boolean {
  const { head, base, labels, revision } = write.expected;
  return [head, base, labels, revision].some((value) => value !== undefined);
}
