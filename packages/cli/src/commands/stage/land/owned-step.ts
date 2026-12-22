import type { LandStep } from './steps.ts';
import type { OwnedDecision } from './owned.ts';

/** Why Land closed tolva's own change, as its `improve/declined` event records it. */
export type CloseOutcome = 'rejected' | 'oversized' | 'undecided' | 'unjustified';

const overBudget = 'transition/over-budget';

/**
 * Pure: how tolva's own pull request that waits for a decision is settled by policy, or undefined
 * while it still waits. A decision asked on an older base is verified again first; then a change
 * over the diff budget is closed for Improve to split, one the recorded judge found unjustified is
 * closed, and one nobody decided within `owned.decideAfter` is closed.
 */
export function ownedStep(owned: OwnedDecision, now: Date): LandStep | undefined {
  const { policy, asked } = owned;
  if (owned.behind > 0)
    return {
      state: 'updating',
      action: 'update',
      reason: 'the decision was asked on an older base; bringing the base in to verify it again',
    };
  const over = asked.find((each) => each.kind === overBudget);
  if (policy.split && over && owned.origin === 'improve')
    return closing('oversized', `over the diff budget: ${over.message}`);
  if (owned.unjustified)
    return closing(
      'unjustified',
      `the judge found the trade-off unjustified: ${owned.unjustified}`,
    );
  if (overdue(owned, now)) return closing('undecided', `no decision within ${hoursOf(policy)}`);
  return undefined;
}

function closing(outcome: Exclude<CloseOutcome, 'rejected'>, reason: string): LandStep {
  return { state: 'settled', action: 'close', reason, close: { outcome, reason } };
}

function overdue({ policy, since }: OwnedDecision, now: Date): boolean {
  if (policy.decideAfter === undefined || since === undefined) return false;
  return now.getTime() - Date.parse(since) >= policy.decideAfter;
}

function hoursOf({ decideAfter = 0 }: OwnedDecision['policy']): string {
  const hours = decideAfter / 3_600_000;
  return `${hours} hour${hours === 1 ? '' : 's'} (owned.decideAfter)`;
}
