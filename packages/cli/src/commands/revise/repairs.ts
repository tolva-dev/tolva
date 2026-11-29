import type { RebaseRequest, UpdateBot } from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';

export type Repair =
  | { kind: 'none'; reason: string }
  | { kind: 'comment'; body: string; reason: string }
  | { kind: 'body'; body: string; reason: string };

/** A conflicting pull request is repaired by asking the update bot that owns it to rebase. */
export function repairFor(
  pull: PullRequestDetails,
  requestedFor: string | undefined,
  request: RebaseRequest | undefined,
): Repair {
  if (pull.mergeableState !== 'dirty')
    return { kind: 'none', reason: `nothing to repair (${pull.mergeableState})` };
  if (requestedFor === pull.headSha)
    return { kind: 'none', reason: 'a rebase was already requested for this head' };
  return (
    request ?? {
      kind: 'none',
      reason: 'conflicts with its base; tolva does not push to this author’s branch',
    }
  );
}

/** What the registered bot that owns the pull request would do to rebase it, if it can be asked. */
export function rebaseRequest(
  pull: PullRequestDetails,
  bots: readonly UpdateBot[],
): RebaseRequest | undefined {
  return bots.find((bot) => bot.owns(pull))?.rebase?.(pull);
}
