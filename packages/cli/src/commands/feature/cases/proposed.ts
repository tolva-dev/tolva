import type { EventReader, RunEvent } from '@tolva/core';
import { fromRepository, type ForgeView, type OpenPullRequest } from '@tolva/forge';

/** The branch claim cases are proposed from: one for the default branch, one per pull request. */
export function casesBranch(pull?: number): string {
  return pull === undefined ? defaultBranch : `${defaultBranch}-pr-${pull}`;
}

/** Whether a head branch is one `feature:cases` proposes from. */
export function isCasesBranch(headRef: string): boolean {
  return headRef === defaultBranch || headRef.startsWith(`${defaultBranch}-`);
}

/** The features an open proposal covers; `all` for one whose write named none (older ones). */
export type Proposed = ReadonlySet<string> | 'all';

/**
 * Pure: the proposals tolva's own writer opened, by pull request number, from the run log's applied
 * `pull-open` writes of `feature:cases`, with the features each write named. The newest write wins.
 */
export function ownProposals(events: readonly RunEvent[]): Map<number, Proposed> {
  const opened = events.flatMap((event) => {
    if (event.kind !== 'write' || event.payload.kind !== 'pull-open') return [];
    const { outcome, number, source, payload } = event.payload;
    if (outcome !== 'applied' || number === undefined || source.command !== command) return [];
    const cases = payload.cases;
    const proposed: Proposed = Array.isArray(cases) ? new Set(cases.map(String)) : 'all';
    return [[number, proposed] as const];
  });
  return new Map(opened.toReversed());
}

/**
 * The features the open claim cases pull requests already propose cases for. Only a pull request
 * tolva opened itself (recorded in the run log) from a branch of this repository counts, so a
 * branch named like a proposal, or a body carrying its markers, suppresses nothing.
 */
export async function proposedFeatures(
  forge: ForgeView,
  read: EventReader,
  repo: string,
): Promise<Proposed> {
  const own = ownProposals(read({ repo, kind: 'write', limit: 500 }));
  const open = (await forge.openPullRequests()).filter((pull) => candidate(pull, own));
  const sameRepo = await Promise.all(
    open.map(async (pull) => fromRepository(await forge.pullRequest(pull.number), repo)),
  );
  const covered = open.flatMap((pull, index) => (sameRepo[index] ? [own.get(pull.number)] : []));
  if (covered.includes('all')) return 'all';
  return new Set(covered.flatMap((ids) => [...(ids ?? [])]));
}

/** Pure: whether an open proposal already covers the feature. */
export function isProposed(proposed: Proposed, id: string): boolean {
  return proposed === 'all' || proposed.has(id);
}

function candidate(pull: OpenPullRequest, own: ReadonlyMap<number, Proposed>): boolean {
  return isCasesBranch(pull.headRef) && own.has(pull.number);
}

const defaultBranch = 'tolva/claim-cases';
const command = 'feature:cases';
