import { readReleaseMarker, type ReleaseMarker } from '@tolva/core';
import type { HeadRepository, RepoRef } from '@tolva/forge';
import { fetchIfPresent } from '@tolva/runtime/git/fetch.ts';
import { gitOrUndefined } from '@tolva/runtime/git/git.ts';
import { isReleaseBranch } from '@tolva/runtime/stage/release-branch.ts';

/** A release candidate's marker, read only from tolva's release branch in the repository itself. */
export function candidateOf(
  pull: { headRef: string; body: string } & HeadRepository,
  repo: RepoRef | string,
): ReleaseMarker | undefined {
  return isReleaseBranch(pull, repo) ? readReleaseMarker(pull.body) : undefined;
}

/** The commit a change is compared with, and whether a candidate's last release tag was missing. */
export interface ReleaseBase {
  commit: string;
  /** The candidate names a last release tag that could not be fetched or resolved. */
  tagMissing: boolean;
}

/**
 * The commit a candidate is compared with: its last release tag, fetched from the origin; the
 * merge base when origin has no such tag, said by `tagMissing`, or when the tag cannot be read;
 * any other fetch failure is thrown.
 */
export async function releaseBase(
  root: string,
  marker: ReleaseMarker | undefined,
  mergeBase: string,
): Promise<ReleaseBase> {
  const since = marker?.since;
  if (!since) return { commit: mergeBase, tagMissing: false };
  await fetchIfPresent(root, [`+refs/tags/${since}:refs/tags/${since}`]);
  const commit = (
    await gitOrUndefined(root, ['rev-parse', '--verify', `${since}^{commit}`])
  )?.trim();
  return commit ? { commit, tagMissing: false } : { commit: mergeBase, tagMissing: true };
}
