import { plannedLabel } from '@tolva/core';
import type { ClosedPullRequest, ForgeView, Issue, OpenPullRequest } from '@tolva/forge';
import {
  implementBranch,
  isImplementBranch,
  readPlanned,
  type PlannedIssue,
} from './planned-issue.ts';

/** Open Build implementation pull requests per repository unless `build.wip` says otherwise. */
export const defaultBuildWip = 1;

export interface Pulls {
  open: readonly OpenPullRequest[];
  closed: readonly ClosedPullRequest[];
}

/**
 * Pure: the open planned issues ready to implement, oldest first (only an idea's when one is
 * named): every issue they depend on is closed, and their branch never had a pull request, so one
 * an owner closed unmerged is not proposed again.
 */
export function readyIssues(
  labeled: readonly Issue[],
  pulls: Pulls,
  only?: number,
): PlannedIssue[] {
  const closed = new Set(labeled.filter(isClosed).map(({ number }) => number));
  const branches = new Set([...pulls.open, ...pulls.closed].map(({ headRef }) => headRef));
  return labeled
    .filter((issue) => !isClosed(issue))
    .flatMap((issue) => readPlanned(issue) ?? [])
    .filter((planned) => only === undefined || planned.idea === only)
    .filter(({ dependsOn }) => dependsOn.every((n) => n !== undefined && closed.has(n)))
    .filter(({ idea, key }) => !branches.has(implementBranch(idea, key)))
    .toSorted((a, b) => a.issue.number - b.issue.number);
}

/** Pure: how many Build implementation pull requests are open. */
export function openImplementations(open: readonly OpenPullRequest[]): number {
  return open.filter(({ headRef }) => isImplementBranch(headRef)).length;
}

/** How many planned issues `stage:build --implement` would take up, none while WIP is full. */
export async function implementationsDue(
  forge: ForgeView,
  wip: number = defaultBuildWip,
): Promise<number> {
  const open = await forge.openPullRequests();
  if (openImplementations(open) >= wip) return 0;
  const [labeled, closed] = await Promise.all([
    forge.labeledIssues(plannedLabel),
    forge.closedPullRequests(),
  ]);
  return readyIssues(labeled, { open, closed }).length;
}

function isClosed(issue: Issue): boolean {
  return issue.state === 'closed';
}
