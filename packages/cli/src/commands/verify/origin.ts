import type { Origin } from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';

/** Changed lines of code an origin may send before a person decides; people are not limited. */
const budgets: Record<Origin, number | null> = {
  human: null,
  build: 1000,
  improve: 300,
  dependency: null,
};

export function originOf(pull: Pick<PullRequestDetails, 'author' | 'headRef'>): Origin {
  if (/^(dependabot|renovate)\[bot\]$/.test(pull.author)) return 'dependency';
  if (pull.headRef.startsWith('tolva/improve/')) return 'improve';
  if (pull.headRef.startsWith('tolva/build/')) return 'build';
  return 'human';
}

export function budgetFor(
  origin: Origin,
  configured: { [origin in Origin]?: number | null | undefined } = {},
): number | null {
  return configured[origin] === undefined ? budgets[origin] : configured[origin];
}
