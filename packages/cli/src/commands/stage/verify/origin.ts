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
 * origins: `tolva/improve/` is Improve, and Build's `tolva/build/` and the feature pull requests of
 * `tolva/features/` are `build`, so a feature change tolva opened never passes as a person's.
 */
export function originOf(
  pull: Pick<PullRequestDetails, 'author' | 'headRef'>,
  bots: readonly UpdateBot[],
): Origin {
  if (bots.some((bot) => bot.owns(pull))) return 'dependency';
  if (pull.headRef.startsWith('tolva/improve/')) return 'improve';
  if (buildBranches.some((prefix) => pull.headRef.startsWith(prefix))) return 'build';
  return 'human';
}

const buildBranches = ['tolva/build/', 'tolva/features/'];

export function budgetFor(
  origin: Origin,
  configured: { [origin in Origin]?: number | null | undefined } = {},
): number | null {
  return configured[origin] === undefined ? budgets[origin] : configured[origin];
}
