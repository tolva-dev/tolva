import type { EventPayload } from '../events/event-payloads.ts';
import type { EventDraft, RunEvent } from '../events/run-event.ts';
import type { Origin } from '../flow/change.ts';
import { revertsOf, type BranchCommit } from './reverts.ts';

/** A closed pull request as trust reads it, its origin and rule already worked out. */
export interface ClosedPull {
  number: number;
  merged: boolean;
  closedAt: string;
  origin: Origin;
  rule?: string | undefined;
  /** The commit the merge left on the default branch. */
  mergeCommit?: string | undefined;
  /** The pull request this one reverts, as the forge recognizes a revert. */
  reverts?: number | undefined;
}

/** One outcome of one pull request, before it becomes an event. */
export interface OutcomeDraft {
  pull: number;
  payload: EventPayload<'pull/outcome'>;
}

/**
 * The `pull/outcome` events not recorded yet: each closed pull request merged or closed, and each
 * merged one a later default-branch commit or pull request reverted.
 */
export function outcomeEvents(
  repo: string,
  pulls: readonly ClosedPull[],
  commits: readonly BranchCommit[],
  recorded: readonly RunEvent[],
): EventDraft[] {
  const seen = new Set(recorded.flatMap(recordedKey));
  const drafts = [...pulls.map(endOf), ...revertsOf(pulls, commits)];
  return drafts
    .filter((draft, index) => drafts.findIndex((each) => keyOf(each) === keyOf(draft)) === index)
    .filter((draft) => !seen.has(keyOf(draft)))
    .map(({ pull, payload }) => ({
      repo,
      subject: { kind: 'pull', number: pull },
      version: payload.commit ?? null,
      kind: 'pull/outcome',
      payload,
    }));
}

/** What a closed pull request says about itself: merged with its commit, or closed. */
function endOf(pull: ClosedPull): OutcomeDraft {
  const { number, merged, closedAt, origin, rule, mergeCommit } = pull;
  const payload = {
    outcome: merged ? ('merged' as const) : ('closed' as const),
    origin,
    ...(rule !== undefined && { rule }),
    at: closedAt,
    ...(merged && mergeCommit !== undefined && { commit: mergeCommit }),
  };
  return { pull: number, payload };
}

function recordedKey(event: RunEvent): string[] {
  if (event.kind !== 'pull/outcome' || event.subject.number === undefined) return [];
  return [keyOf({ pull: event.subject.number, payload: event.payload })];
}

function keyOf({ pull, payload }: OutcomeDraft): string {
  return `${pull}:${payload.outcome}`;
}
