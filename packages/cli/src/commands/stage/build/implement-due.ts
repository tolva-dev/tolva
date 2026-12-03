import { plannedLabel, replanLabel } from '@tolva/core';
import {
  repositoryBranches,
  type ClosedPullRequest,
  type ForgeView,
  type Issue,
  type OpenPullRequest,
} from '@tolva/forge';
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
 * an owner closed unmerged is not proposed again. An idea going back to planning (one of its
 * issues is `tolva:replan`) has none ready until its new plan is open.
 */
export function readyIssues(
  labeled: readonly Issue[],
  pulls: Pulls,
  only?: number,
): PlannedIssue[] {
  const done = labeled.filter((issue) => isClosed(issue) && !isReplanned(issue));
  const closed = new Set(done.map(({ number }) => number));
  const replanning = replanningIdeas(labeled);
  const branches = new Set([...pulls.open, ...pulls.closed].map(({ headRef }) => headRef));
  return labeled
    .filter((issue) => !isClosed(issue))
    .flatMap((issue) => readPlanned(issue) ?? [])
    .filter((planned) => only === undefined || planned.idea === only)
    .filter(({ idea }) => !replanning.has(idea))
    .filter(({ dependsOn }) => dependsOn.every((n) => n !== undefined && closed.has(n)))
    .filter(({ idea, key }) => !branches.has(implementBranch(idea, key)))
    .toSorted((a, b) => a.issue.number - b.issue.number);
}

/** Pure: how many Build implementation pull requests are open. */
export function openImplementations(open: readonly OpenPullRequest[]): number {
  return open.filter(({ headRef }) => isImplementBranch(headRef)).length;
}

/**
 * How many planned issues `stage:build --implement` would take up, none while WIP is full; an
 * issue `tried` already says was attempted at its current text and head is not counted.
 */
export async function implementationsDue(
  forge: ForgeView,
  wip: number = defaultBuildWip,
  tried: (issue: Issue) => boolean = () => false,
): Promise<number> {
  const open = repositoryBranches(await forge.openPullRequests(), forge.repo);
  if (openImplementations(open) >= wip) return 0;
  const [labeled, closed] = await Promise.all([
    forge.labeledIssues(plannedLabel),
    forge.closedPullRequests().then((pulls) => repositoryBranches(pulls, forge.repo)),
  ]);
  return readyIssues(labeled, { open, closed }).filter(({ issue }) => !tried(issue)).length;
}

/** Pure: the ideas with an open planned issue that went over its budget. */
export function replanningIdeas(labeled: readonly Issue[]): Set<number> {
  const over = labeled.filter((issue) => !isClosed(issue) && isReplanned(issue));
  return new Set(over.flatMap((issue) => readPlanned(issue)?.idea ?? []));
}

function isReplanned(issue: Issue): boolean {
  return issue.labels.includes(replanLabel);
}

function isClosed(issue: Issue): boolean {
  return issue.state === 'closed';
}
