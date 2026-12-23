import { rejectionOf, reviseAttemptPrefix } from '@tolva/core';
import { gateNote, type Gate } from '@tolva/forge';

/** The origins of tolva's own changes, the only ones Land closes when Verify rejects them. */
export const ownOrigins: readonly string[] = ['improve', 'build', 'learn'];
const verdictStatuses: readonly string[] = ['tolva/verify', 'tolva/review'];

/** Why `tolva/verify` rejected tolva's own change on this head; undefined for any other. */
export function rejectedBy(checks: readonly Gate[], origin: string): string | undefined {
  if (!ownOrigins.includes(origin)) return undefined;
  const verify = checks.find(
    (check) => check.name === 'tolva/verify' && check.conclusion === 'failure',
  );
  return verify && rejectionOf(gateNote(verify));
}

/** The checks besides tolva's own verdicts that failed on the head: what Revise can repair. */
export function repairableFailures(checks: readonly Gate[]): string[] {
  return checks
    .filter((check) => check.conclusion === 'failure' && !verdictStatuses.includes(check.name))
    .map((check) => check.name);
}

/** How many times Revise has revised the pull request, from its markers in the comments. */
export function reviseAttempts(comments: readonly string[]): number {
  return comments.filter((comment) => comment.includes(reviseAttemptPrefix)).length;
}

/**
 * Whether Revise gets its one try at a rejected head before Land closes it: only when the cause may
 * be fixable (another check failed, as when the change did not build) and it has not revised yet.
 * A change that built and simply had no effect is closed at once.
 */
export function reviseFirst(failing: readonly string[], attempts: number): boolean {
  return failing.length > 0 && attempts === 0;
}
