import {
  fileKind,
  type DependencyJump,
  type DiffFile,
  type IsTestFile,
  type UpdateType,
  type WorkProfile,
} from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';
import type { PullChange } from '../selection-change.ts';

/** The pull request facts classification reads. */
export type ProfiledPull = Pick<PullRequestDetails, 'title' | 'body' | 'labels'>;

/**
 * Pure: what the rules see of a pull request: its origin, the Improve rule its branch names, the
 * dependency it moves and how far, its labels, and the kind of each changed file. Only a person's
 * pull request carries its text, since only free text may be judged.
 */
export function pullProfile(
  pull: ProfiledPull,
  change: PullChange,
  files: readonly Pick<DiffFile, 'path'>[],
  isTest: IsTestFile,
): WorkProfile {
  return {
    origin: change.origin,
    ...(change.improveRule && { rule: change.improveRule }),
    ...(change.origin === 'dependency' && { dependency: dependencyOf(change) }),
    labels: pull.labels,
    files: files.map(({ path }) => ({ path, kind: fileKind(path, isTest) })),
    ...(change.origin === 'human' && { text: { title: pull.title, body: pull.body } }),
  };
}

function dependencyOf({ dependency = '', dependencyJump }: PullChange) {
  return { name: dependency, jump: jumpOf(dependencyJump) };
}

function jumpOf(jump: UpdateType | undefined): DependencyJump {
  return jump === undefined || jump === 'unknown' ? 'other' : jump;
}
