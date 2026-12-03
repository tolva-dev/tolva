import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { uncoveredFeatures } from '../../feature/cases/coverage.ts';
import { isCasesBranch } from '../../feature/cases/proposed.ts';
import type { RunEvent, WorkItem } from '@tolva/core';
import { fromRepository, type OpenPullRequest } from '@tolva/forge';

/** The features on the clone's default branch with claims no case names, for the cases loop. */
export async function uncoveredCount(path: string): Promise<number> {
  return (await uncoveredFeatures(await gitFileSystem(path, 'HEAD'))).length;
}

/**
 * Pure: whether the cases loop proposes for a pull request: the default branch has uncovered
 * claims or opts in to proposed claims, and the pull request is not a claim cases proposal's branch
 * in the repository (a fork's branch named like one still gets cases). Whether a proposal for it is
 * open is the command's to say, once per head, since a branch name alone proves nothing.
 */
export function casesDue(
  pull: OpenPullRequest,
  swept: { slug: string; uncovered?: number | undefined; proposeClaims?: boolean | undefined },
): boolean {
  const proposal = fromRepository(pull, swept.slug) && isCasesBranch(pull.headRef);
  const wanted = (swept.uncovered ?? 0) > 0 || swept.proposeClaims === true;
  return wanted && !proposal;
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
