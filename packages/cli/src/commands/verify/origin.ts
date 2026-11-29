import type { Origin, UpdateBot } from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';
import { builtins } from '../../runtime/builtins/index.ts';

/** Changed lines of code an origin may send before a person decides; people are not limited. */
const budgets: Record<Origin, number | null> = {
  human: null,
  build: 1000,
  improve: 300,
  dependency: null,
};

/** Pull requests a registered update bot owns are dependency updates. */
export function originOf(
  pull: Pick<PullRequestDetails, 'author' | 'headRef'>,
  bots: readonly UpdateBot[] = builtins.bots,
): Origin {
  if (bots.some((bot) => bot.owns(pull))) return 'dependency';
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
