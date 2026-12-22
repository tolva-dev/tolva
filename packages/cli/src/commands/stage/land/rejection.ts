import { reviseBlockedMarker } from '@tolva/core';
import type { ForgeView, Gate, PullRequestDetails } from '@tolva/forge';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { rejectedBy, repairableFailures, reviseAttempts, reviseFirst } from '../rejection.ts';
import { mayPush } from '../revise/snapshot.ts';
import type { LandStep } from './steps.ts';

/** `tolva/verify` rejected tolva's own change on the head. */
export interface Rejection {
  /** Why: each indicator before and after, or the finding. */
  reason: string;
  /** Revise has its one try first: another check failed and it has not revised the change yet. */
  revising: boolean;
}

/** The head's rejection, reading the comments only when Revise might still try. */
export async function readRejection(
  ctx: CommandContext,
  forge: ForgeView,
  pull: PullRequestDetails,
  checks: readonly Gate[],
  origin: string,
): Promise<Rejection | undefined> {
  const reason = rejectedBy(checks, origin);
  if (reason === undefined) return undefined;
  const failing = repairableFailures(checks);
  const pushable = mayPush(ctx.config.repo?.revise ?? {}, origin, pull, forge.repo);
  if (failing.length === 0 || !pushable) return { reason, revising: false };
  const comments = await forge.comments(pull.number, 'pull');
  const blocked = comments.some((comment) => blockedOn(comment, pull.headSha));
  return { reason, revising: !blocked && reviseFirst(failing, reviseAttempts(comments)) };
}

/** The agent was blocked on this head, on whichever base Revise keyed its marker by. */
function blockedOn(comment: string, head: string): boolean {
  const marker = reviseBlockedMarker(head);
  return comment.includes(marker) || comment.includes(`${marker.slice(0, -' -->'.length)} base=`);
}

/** Close the rejected change, or wait while Revise has its one try at the failing checks. */
export function rejectionStep({ reason, revising }: Rejection): LandStep {
  if (revising)
    return {
      state: 'pending',
      reason: 'tolva/verify rejected this head; Revise gets one try at the failing checks first',
    };
  const why = reason ? `: ${reason}` : '';
  const close = { outcome: 'rejected' as const, reason };
  return {
    state: 'rejected',
    action: 'close',
    reason: `tolva/verify rejected this head${why}`,
    close,
  };
}
