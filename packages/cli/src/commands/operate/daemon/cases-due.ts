import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { uncoveredFeatures } from '../../feature/cases/coverage.ts';
import { casesBranch, isCasesBranch } from '../../feature/cases/proposed.ts';
import type { RunEvent, WorkItem } from '@tolva/core';
import type { OpenPullRequest } from '@tolva/forge';

/** The features on the clone's default branch with claims no case names, for the cases loop. */
export async function uncoveredCount(path: string): Promise<number> {
  return (await uncoveredFeatures(await gitFileSystem(path, 'HEAD'))).length;
}

/**
 * Pure: whether the cases loop proposes for a pull request: the default branch has uncovered
 * claims, the pull request is not itself a claim cases proposal, and none is open for it.
 */
export function casesDue(
  pull: OpenPullRequest,
  swept: { pulls: readonly OpenPullRequest[]; uncovered?: number | undefined },
): boolean {
  const proposal = casesBranch(pull.number);
  return (
    (swept.uncovered ?? 0) > 0 &&
    !isCasesBranch(pull.headRef) &&
    !swept.pulls.some((each) => each.headRef === proposal)
  );
}

/** Pure: whether `feature:cases` already ran for the item's pull request at its head. */
export function casesChecked(item: WorkItem, events: readonly RunEvent[]): boolean {
  if (item.kind !== 'cases' || item.subject.kind !== 'pull') return false;
  const subject = item.subject.number;
  return events.some(
    (event) =>
      event.kind === 'command/run' &&
      event.payload.command === 'feature:cases' &&
      event.subject.kind === 'pull' &&
      event.subject.number === subject &&
      checkedHead(event.payload.envelope) === item.version,
  );
}

function checkedHead(envelope: unknown): string | undefined {
  const head = (envelope as { result?: { head?: unknown } } | null)?.result?.head;
  return typeof head === 'string' ? head : undefined;
}
