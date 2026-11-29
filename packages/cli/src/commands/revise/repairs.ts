import type { UpdateBot } from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';
import { builtins } from '../../runtime/builtins/index.ts';

export type Repair =
  | { kind: 'none'; reason: string }
  | { kind: 'comment'; body: string; reason: string }
  | { kind: 'body'; body: string; reason: string };

/** A conflicting pull request is repaired by asking the update bot that owns it to rebase. */
export function repairFor(
  pull: PullRequestDetails,
  requestedFor: string | undefined,
  bots: readonly UpdateBot[] = builtins.bots,
): Repair {
  if (pull.mergeableState !== 'dirty')
    return { kind: 'none', reason: `nothing to repair (${pull.mergeableState})` };
  if (requestedFor === pull.headSha)
    return { kind: 'none', reason: 'a rebase was already requested for this head' };
  const request = bots.find((bot) => bot.owns(pull))?.rebase?.(pull);
  return (
    request ?? {
      kind: 'none',
      reason: 'conflicts with its base; tolva does not push to this author’s branch',
    }
  );
}
