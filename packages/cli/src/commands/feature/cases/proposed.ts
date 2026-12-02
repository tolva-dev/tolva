import { readClaimCasesMarkers } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';

/** The branch claim cases are proposed from: one for the default branch, one per pull request. */
export function casesBranch(pull?: number): string {
  return pull === undefined ? defaultBranch : `${defaultBranch}-pr-${pull}`;
}

/** Whether a head branch is one `feature:cases` proposes from. */
export function isCasesBranch(headRef: string): boolean {
  return headRef === defaultBranch || headRef.startsWith(`${defaultBranch}-`);
}

/** The features an open proposal covers; `all` for one whose body names none (older ones). */
export type Proposed = ReadonlySet<string> | 'all';

/** Pure: the features a proposal's body marks. */
export function markedFeatures(body: string): Proposed {
  const ids = readClaimCasesMarkers(body);
  return ids.length > 0 ? new Set(ids) : 'all';
}

/** The features the open claim cases pull requests already propose cases for. */
export async function proposedFeatures(forge: ForgeView): Promise<Proposed> {
  const open = (await forge.openPullRequests()).filter((pull) => isCasesBranch(pull.headRef));
  const bodies = await Promise.all(
    open.map(async (pull) => (await forge.pullRequest(pull.number)).body),
  );
  const marked = bodies.map(markedFeatures);
  if (marked.includes('all')) return 'all';
  return new Set(marked.flatMap((ids) => [...ids]));
}

/** Pure: whether an open proposal already covers the feature. */
export function isProposed(proposed: Proposed, id: string): boolean {
  return proposed === 'all' || proposed.has(id);
}

const defaultBranch = 'tolva/claim-cases';
