import type { Origin, UpdateBot } from '@tolva/core';
import {
  fromRepository,
  type HeadRepository,
  type PullRequestDetails,
  type RepoRef,
} from '@tolva/forge';

/** Changed lines of code an origin may send before a person decides; people are not limited. */
const budgets: Record<Origin, number | null> = {
  human: null,
  build: 1000,
  improve: 300,
  learn: 300,
  dependency: null,
};

/**
 * Pull requests a registered update bot owns are dependency updates; tolva's own branches are its
 * origins: `tolva/improve/` is Improve, Learn's `tolva/learn/` is `learn`, and Build's `tolva/build/`, the feature pull requests of
 * `tolva/features/`, the claim cases proposals of `tolva/claim-cases` (which may propose goal
 * claims), and a release candidate from `tolva/release/` are `build`, so a change tolva opened
 * never passes as a person's. A branch name is read only when the head lives in `repo` itself: a
 * fork's branch, named however it likes, is a person's.
 */
export function originOf(
  pull: Pick<PullRequestDetails, 'author' | 'headRef'> & HeadRepository,
  bots: readonly UpdateBot[],
  repo: RepoRef | string,
): Origin {
  if (bots.some((bot) => bot.owns(pull))) return 'dependency';
  return fromRepository(pull, repo) ? branchOrigin(pull.headRef) : 'human';
}

/** The rule slug an Improve branch names, such as `unused-file`; `undefined` for other branches. */
export function improveRuleOf(origin: Origin, headRef: string): string | undefined {
  return origin === 'improve' ? headRef.slice(improveBranch.length) : undefined;
}

function branchOrigin(headRef: string): Origin {
  if (headRef.startsWith(improveBranch)) return 'improve';
  if (headRef.startsWith(learnBranch)) return 'learn';
  if (buildBranches.some((prefix) => headRef.startsWith(prefix))) return 'build';
  return 'human';
}

const improveBranch = 'tolva/improve/';
const learnBranch = 'tolva/learn/';
const buildBranches = ['tolva/build/', 'tolva/features/', 'tolva/claim-cases', 'tolva/release/'];

export function budgetFor(
  origin: Origin,
  configured: { [origin in Origin]?: number | null | undefined } = {},
): number | null {
  return configured[origin] === undefined ? budgets[origin] : configured[origin];
}
