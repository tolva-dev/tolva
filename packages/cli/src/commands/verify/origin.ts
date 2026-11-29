import type { Origin } from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';

const budgets: Record<Origin, number | null> = {
  human: 1000,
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

export function budgetFor(origin: Origin): number | null {
  return budgets[origin];
}
