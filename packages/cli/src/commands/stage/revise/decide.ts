import type { Step } from '@tolva/core';
import { reviseFirst } from '../rejection.ts';
import { repairFor } from './repairs.ts';
import type { ReviseSnapshot } from './snapshot.ts';

/**
 * Pure: at most one repair for a pull request, expecting the head it saw. tolva's own pull request
 * behind its base gets the base first, before any agent repair, so its checks run on current code;
 * a head Verify rejected for no effect is left for Land to close, with no base brought in.
 */
export function decideRevise(snapshot: ReviseSnapshot): Step {
  if (!snapshot.pushable) return askBot(snapshot);
  if (closing(snapshot))
    return { action: undefined, reason: 'tolva/verify rejected this head; Land closes it' };
  const update = updateReason(snapshot);
  if (update) return push(snapshot, 'update', update);
  if (snapshot.blockedThisHead)
    return { action: undefined, reason: 'the agent is blocked on this head' };
  if (snapshot.revisedThisHead) return { action: undefined, reason: 'already revised this head' };
  if (snapshot.attempts >= snapshot.attemptLimit)
    return { action: { ...target(snapshot), kind: 'escalate', reason: 'attempt limit reached' } };
  const mode = repairMode(snapshot);
  if (!mode) return { action: undefined, reason: 'nothing to repair' };
  if (mode === 'fix' && !snapshot.configured && !snapshot.agent)
    return {
      action: undefined,
      reason: 'neither revise.fix, revise.test, nor a repair agent is configured',
    };
  return push(snapshot, mode, `would ${mode}`);
}

/** Land closes a rejected head unless Revise gets its one try, so the base is not brought in. */
function closing(snapshot: ReviseSnapshot): boolean {
  return snapshot.rejected && !reviseFirst(snapshot.repairable, snapshot.attempts);
}

/** Why tolva's own pull request should take its base now, if it should. */
function updateReason(snapshot: ReviseSnapshot): string | undefined {
  const { owned, behind, updatedThisHead, failing, refreshBehind, pull } = snapshot;
  if (!owned || behind === 0 || updatedThisHead || pull.mergeability === 'conflict') return;
  const commits = `${behind} commit${behind === 1 ? '' : 's'} behind its base`;
  if (failing.length > 0) return `would update: the checks fail and the branch is ${commits}`;
  if (refreshBehind !== undefined && behind >= refreshBehind)
    return `would update: the branch is ${commits} (revise.refreshBehind ${refreshBehind})`;
  return undefined;
}

function repairMode(snapshot: ReviseSnapshot) {
  if (snapshot.pull.mergeability === 'conflict') return 'merge';
  return snapshot.failing.length > 0 ? 'fix' : undefined;
}

function push(snapshot: ReviseSnapshot, mode: string, reason: string): Step {
  return { action: { ...target(snapshot), kind: 'revise', reason, payload: { push: mode } } };
}

function target(snapshot: ReviseSnapshot) {
  return { subject: `#${snapshot.pull.number}`, expected: { head: snapshot.head } };
}

function askBot(snapshot: ReviseSnapshot): Step {
  const requestedFor = snapshot.revisedThisHead ? snapshot.head : undefined;
  const repair = repairFor(snapshot.pull, requestedFor, snapshot.rebase);
  if (repair.kind === 'none') return { action: undefined, reason: repair.reason };
  const payload = { repair: repair.kind, body: repair.body };
  return { action: { ...target(snapshot), kind: 'revise', reason: repair.reason, payload } };
}
