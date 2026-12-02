import { revisionOf, type EventReader, type RunEvent } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import type { BudgetContext } from '../../../runtime/limits/budget.ts';

/** The kind of work implementation calls count against, as their `agent/report` names it. */
export const implementWork = 'build-implement';

/** Pure: what an attempt is for: the planned issue's text and the default branch head. */
export function attemptVersion(issue: Issue, head: string): string {
  return `${revisionOf(issue.body).slice(0, 12)}@${head}`;
}

/**
 * Pure: why an earlier call stops another one, or undefined: a blocked or declined call waits
 * until the issue's text changes; any other waits as well for the default branch to move.
 */
export function attemptedBefore(events: readonly RunEvent[], version: string): string | undefined {
  const [text] = version.split('@');
  const call = events
    .flatMap((event) => (event.kind === 'agent/task' ? [event] : []))
    .filter((event) => event.payload.stage === implementWork)
    .find((event) => {
      const stops = ['blocked', 'declined'].includes(event.payload.outcome);
      return event.version === version || (stops && event.version?.split('@')[0] === text);
    });
  return (
    call &&
    `tried before (${call.payload.outcome}); waits for the issue or the default branch to change`
  );
}

/** Why an earlier call on the planned issue stops another one now, from the run log. */
export function earlierAttempt(
  ctx: BudgetContext,
  repo: string,
  issue: Issue,
  head: string,
): string | undefined {
  return attemptIn(ctx.events.query, repo, issue, head);
}

/** The same from any run log reader, such as the daemon's sweep before it proposes the work. */
export function attemptIn(
  read: EventReader,
  repo: string,
  issue: Issue,
  head: string,
): string | undefined {
  const query = { repo, kind: 'agent/task' as const, subject: `issue/${issue.number}`, limit: 100 };
  return attemptedBefore(read(query), attemptVersion(issue, head));
}
