import { basename } from 'node:path';
import {
  dependencyUpdates,
  parseUnifiedDiff,
  versionJump,
  type DependencyUpdateReader,
  type EventReader,
} from '@tolva/core';
import type { ClosedPullRequest, ForgeView } from '@tolva/forge';
import { git } from '@tolva/runtime/git/git.ts';
import { withContents } from '@tolva/runtime/dependencies/contents.ts';
import { isReleaseBranch } from '@tolva/runtime/stage/release-branch.ts';

/** A merged pull request a release ships. */
export interface MergedPull {
  number: number;
  title: string;
  url: string;
  body: string;
}

/** The pull requests whose merge commit is one of the changes since the last release. */
export async function mergedPulls(forge: ForgeView, merged: readonly string[]) {
  const commits = new Set(merged);
  const closed = await forge.closedPullRequests();
  return closed
    .filter((pull) => pull.mergeCommit !== undefined && commits.has(pull.mergeCommit))
    .filter((pull) => !isReleaseBranch(pull, forge.repo))
    .map((pull) => mergedPull(forge, pull))
    .sort((a, b) => a.number - b.number);
}

/**
 * The pulls with a finding of a kind the policy calls breaking, from the run log: only the
 * findings of the last head Verify judged on each, the head that merged, as an older head's may
 * have been fixed since.
 */
export function breakingPulls(
  read: EventReader,
  repo: string,
  pulls: readonly MergedPull[],
  kinds: readonly string[],
): number[] {
  if (kinds.length === 0) return [];
  return pulls
    .map((pull) => pull.number)
    .filter((number) => breaksAtLastHead(read, repo, `pull/${number}`, kinds));
}

function breaksAtLastHead(
  read: EventReader,
  repo: string,
  subject: string,
  kinds: readonly string[],
): boolean {
  const [last] = read({ repo, kind: 'verdict', subject, limit: 1 });
  if (!last?.version) return false;
  return read({ repo, kind: 'finding', subject }).some(
    (event) =>
      event.kind === 'finding' &&
      event.version === last.version &&
      kinds.includes(event.payload.finding.kind),
  );
}

/** Where direct dependencies moved: the manifests the ecosystems edit, and their readers. */
export interface DependencySources {
  manifests: readonly string[];
  readers: readonly DependencyUpdateReader[];
}

/** The direct dependencies the manifests moved a major version since the last release. */
export async function dependencyMajors(
  root: string,
  revisions: { base: string; head: string },
  { manifests, readers }: DependencySources,
): Promise<string[]> {
  const diff = await git(root, ['diff', '--no-color', revisions.base, revisions.head]);
  const files = parseUnifiedDiff(diff).filter((file) => manifests.includes(basename(file.path)));
  const updates = dependencyUpdates(await withContents(files, { root, ...revisions }), readers);
  const majors = updates.filter(({ from, to }) => versionJump(from, to) === 'major');
  return [...new Set(majors.map((update) => update.name))];
}

function mergedPull(forge: ForgeView, pull: ClosedPullRequest): MergedPull {
  const url = forge.web.pull?.replace('{number}', String(pull.number)) ?? `#${pull.number}`;
  return { number: pull.number, title: pull.title ?? `#${pull.number}`, url, body: pull.body };
}
