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
import { withContents, type Revisions } from '@tolva/runtime/dependencies/contents.ts';
import { improveRuleOf } from './origin.ts';

/** The diff of a pull request and the readers of its dependency updates. */
export interface ChangeDiff {
  files: readonly DiffFile[];
  revisions: Revisions;
  readers: readonly DependencyUpdateReader[];
}

/** What runtime selection reads about a pull request, and the dependency a dependency update moves. */
export interface PullChange extends SelectionChange {
  /** The dependency of the largest jump, else the one the title names; empty when unread. */
  dependency?: string | undefined;
}

/** What runtime selection and classification read about a pull request of `origin`. */
export async function selectionChange(
  origin: Origin,
  pull: Pick<PullRequestDetails, 'headRef' | 'title'>,
  diff: ChangeDiff,
): Promise<PullChange> {
  if (origin === 'improve') return { origin, improveRule: improveRuleOf(origin, pull.headRef) };
  if (origin !== 'dependency') return { origin };
  const { name, jump } = await dependencyOf(diff, pull.title);
  return { origin, dependencyJump: jump, dependency: name };
}

/** The largest jump among the updates the readers find in the diff, else the one `title` names. */
export async function dependencyJumpOf(diff: ChangeDiff, title: string): Promise<UpdateType> {
  return (await dependencyOf(diff, title)).jump;
}

/** The dependency of the largest jump the readers find in the diff, else the one `title` names. */
export async function dependencyOf(
  { files, revisions, readers }: ChangeDiff,
  title: string,
): Promise<{ name: string; jump: UpdateType }> {
  const updates = dependencyUpdates(await withContents(files, revisions), readers);
  const jumps = updates.map(({ from, to }) => versionJump(from, to));
  const jump = largestJump(jumps);
  if (!jump || jump === 'unknown') return { name: titledName(title), jump: updateTypeOf(title) };
  return { name: updates[jumps.indexOf(jump)]?.name ?? '', jump };
}

function titledName(title: string): string {
  return /^(?:\S+: )?(?:bump|update) (\S+)/i.exec(title)?.[1] ?? '';
}
