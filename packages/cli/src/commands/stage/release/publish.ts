import { changelogSection, readReleaseMarker, repositorySubject, type Write } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import { gitOrUndefined } from '@tolva/runtime/git/git.ts';
import { isReleaseBranch } from '@tolva/runtime/stage/release-branch.ts';
import { tagExists } from './history.ts';

/** A merged release candidate whose tag does not exist yet. */
export interface PendingRelease {
  number: number;
  version: string;
  tag: string;
  commit: string;
}

/**
 * The latest merged release candidate, when its merge commit is on the default branch and its tag
 * is missing on the origin. Its marker is read only from tolva's release branch.
 */
export async function pendingRelease(
  root: string,
  forge: ForgeView,
  where: { base: string; prefix: string },
): Promise<PendingRelease | undefined> {
  const merged = (await forge.closedPullRequests()).find(
    (pull) => isReleaseBranch(pull, forge.repo) && pull.mergeCommit !== undefined,
  );
  const marker = merged && readReleaseMarker(merged.body);
  if (!merged?.mergeCommit || !marker) return undefined;
  const tag = `${where.prefix}${marker.version}`;
  const onBase = await gitOrUndefined(root, [
    'merge-base',
    '--is-ancestor',
    merged.mergeCommit,
    `origin/${where.base}`,
  ]);
  if (onBase === undefined || (await tagExists(root, tag))) return undefined;
  return { number: merged.number, version: marker.version, tag, commit: merged.mergeCommit };
}

/** The tag and forge release of a merged candidate, with its notes from the changelog it merged. */
export async function publishWrite(
  root: string,
  pending: PendingRelease,
  changelog: string,
): Promise<Write> {
  const text = await gitOrUndefined(root, ['show', `${pending.commit}:${changelog}`]);
  const notes = changelogSection(text, pending.version) || `Release ${pending.version}.`;
  return {
    kind: 'release',
    subject: repositorySubject,
    payload: { tag: pending.tag, sha: pending.commit, title: pending.tag, body: notes },
    expected: {},
    as: 'tolva',
    source: { command: 'stage:release', action: 'publish' },
  };
}
