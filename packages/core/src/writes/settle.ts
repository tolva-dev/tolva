import { withDecisionMark } from '../outbound/decision-marker.ts';
import type { WriteObserved } from './stale.ts';
import type { Write } from './write.ts';

/**
 * The write as it will be performed, once its subject was re-read: a marker-only issue update
 * becomes the re-read body with its decision marker rewritten, so nothing else in it changes.
 */
export function settleWrite(write: Write, observed: WriteObserved | undefined): Write {
  if (write.kind !== 'issue-update') return write;
  const { body, decision } = write.payload;
  if (body !== undefined || !decision || observed?.body === undefined) return write;
  const settled = withDecisionMark(observed.body, decision);
  return { ...write, payload: { ...write.payload, body: settled } };
}
