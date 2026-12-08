import type { Step } from '@tolva/core';
import { reviseFirst } from '../rejection.ts';
import { repairFor } from './repairs.ts';
import type { ReviseSnapshot } from './snapshot.ts';

/** Pure: at most one repair for a pull request, expecting the head it saw. */
export function decideRevise(snapshot: ReviseSnapshot): Step {
  const subject = `#${snapshot.pull.number}`;
  const expected = { head: snapshot.head };
  if (!snapshot.pushable) {
    const requestedFor = snapshot.revisedThisHead ? snapshot.head : undefined;
    const repair = repairFor(snapshot.pull, requestedFor, snapshot.rebase);
    if (repair.kind === 'none') return { action: undefined, reason: repair.reason };
    return {
      action: {
        kind: 'revise',
        subject,
        expected,
        reason: repair.reason,
        payload: { repair: repair.kind, body: repair.body },
      },
    };
  }
  if (snapshot.blockedThisHead)
    return { action: undefined, reason: 'the agent is blocked on this head' };
  if (snapshot.revisedThisHead) return { action: undefined, reason: 'already revised this head' };
  if (snapshot.rejected && !reviseFirst(snapshot.repairable, snapshot.attempts))
    return { action: undefined, reason: 'tolva/verify rejected this head; Land closes it' };
  if (snapshot.attempts >= snapshot.attemptLimit)
    return { action: { kind: 'escalate', subject, expected, reason: 'attempt limit reached' } };
  const mode =
    snapshot.pull.mergeability === 'conflict'
      ? 'merge'
      : snapshot.failing.length > 0
        ? 'fix'
        : undefined;
  if (!mode) return { action: undefined, reason: 'nothing to repair' };
  if (mode === 'fix' && !snapshot.configured && !snapshot.agent)
    return {
      action: undefined,
      reason: 'neither revise.fix, revise.test, nor a repair agent is configured',
    };
  return {
    action: { kind: 'revise', subject, expected, reason: `would ${mode}`, payload: { push: mode } },
  };
}
