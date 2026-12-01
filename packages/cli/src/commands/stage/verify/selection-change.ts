import {
  dependencyUpdates,
  largestJump,
  updateTypeOf,
  versionJump,
  type DependencyUpdateReader,
  type DiffFile,
  type Origin,
  type SelectionChange,
  type UpdateType,
} from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';
import { withContents, type Revisions } from '../review/dependency/contents.ts';
import { improveRuleOf } from './origin.ts';

/** The diff of a pull request and the readers of its dependency updates. */
export interface ChangeDiff {
  files: readonly DiffFile[];
  revisions: Revisions;
  readers: readonly DependencyUpdateReader[];
}

/** What runtime selection reads about a pull request of `origin`. */
export async function selectionChange(
  origin: Origin,
  pull: Pick<PullRequestDetails, 'headRef' | 'title'>,
  diff: ChangeDiff,
): Promise<SelectionChange> {
  if (origin === 'improve') return { origin, improveRule: improveRuleOf(origin, pull.headRef) };
  if (origin !== 'dependency') return { origin };
  return { origin, dependencyJump: await dependencyJumpOf(diff, pull.title) };
}

/** The largest jump among the updates the readers find in the diff, else the one `title` names. */
export async function dependencyJumpOf(
  { files, revisions, readers }: ChangeDiff,
  title: string,
): Promise<UpdateType> {
  const updates = dependencyUpdates(await withContents(files, revisions), readers);
  const jump = largestJump(updates.map(({ from, to }) => versionJump(from, to)));
  return jump && jump !== 'unknown' ? jump : updateTypeOf(title);
}
