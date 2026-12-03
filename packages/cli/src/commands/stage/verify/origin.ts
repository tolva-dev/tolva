import type { Origin, UpdateBot } from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';

/** Changed lines of code an origin may send before a person decides; people are not limited. */
const budgets: Record<Origin, number | null> = {
  human: null,
  build: 1000,
  improve: 300,
  dependency: null,
};

/**
 * Pull requests a registered update bot owns are dependency updates; tolva's own branches are its
 * origins: `tolva/improve/` is Improve, and Build's `tolva/build/`, the feature pull requests of
 * `tolva/features/`, and the claim cases proposals of `tolva/claim-cases` (which may propose goal
 * claims) are `build`, so a feature change tolva opened never passes as a person's.
 */
export function originOf(
  pull: Pick<PullRequestDetails, 'author' | 'headRef'>,
  bots: readonly UpdateBot[],
): Origin {
  if (bots.some((bot) => bot.owns(pull))) return 'dependency';
  if (pull.headRef.startsWith(improveBranch)) return 'improve';
  if (buildBranches.some((prefix) => pull.headRef.startsWith(prefix))) return 'build';
  return 'human';
}

/** The rule slug an Improve branch names, such as `unused-file`; `undefined` for other branches. */
export function improveRuleOf(origin: Origin, headRef: string): string | undefined {
  return origin === 'improve' ? headRef.slice(improveBranch.length) : undefined;
}

const improveBranch = 'tolva/improve/';
const buildBranches = ['tolva/build/', 'tolva/features/', 'tolva/claim-cases'];

export function budgetFor(
  origin: Origin,
  configured: { [origin in Origin]?: number | null | undefined } = {},
): number | null {
  return configured[origin] === undefined ? budgets[origin] : configured[origin];
}
