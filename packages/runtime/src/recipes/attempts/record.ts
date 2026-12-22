import type { AgentScope, AttemptResult, EventDraft } from '@tolva/core';

/** Records every `agent/task` and `agent/report` with the attempt they belong to. */
export function stampAttempt(
  record: (event: EventDraft) => void,
  index: number,
): (event: EventDraft) => void {
  return (event) => record(attemptStamped(event, index));
}

/** The `attempt/result` of one task's attempts, under the scope its agent calls are recorded in. */
export function attemptResultEvent(
  { repo, subject, version, stage }: AgentScope,
  result: Omit<AttemptResult, 'stage'>,
): EventDraft {
  return { repo, subject, version, kind: 'attempt/result', payload: { stage, ...result } };
}

/** The event with its attempt index when it is an `agent/task` or `agent/report`; else as it is. */
export function attemptStamped(event: EventDraft, attempt: number): EventDraft {
  if (event.kind === 'agent/task') return { ...event, payload: { ...event.payload, attempt } };
  if (event.kind === 'agent/report') return { ...event, payload: { ...event.payload, attempt } };
  return event;
}
