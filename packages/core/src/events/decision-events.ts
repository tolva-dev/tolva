import {
  decisionId,
  type Answer,
  type Answers,
  type Decision,
  type IgnoredBecause,
  type Resolution,
} from '../decisions/decisions.ts';
import type { EventPayload } from './event-payloads.ts';
import type { EventDraft } from './run-event.ts';

/** `decision/answered` for every answer, valid or ignored, then `decision/resolved` unless open. */
export function decisionEvents(
  repo: string,
  decision: Decision,
  answers: Answers,
  resolution: Resolution,
): EventDraft[] {
  const base = { repo, subject: decision.subject, version: decision.version ?? null };
  const id = decisionId(decision);
  const answered = (answer: Answer, because?: IgnoredBecause): EventDraft => ({
    ...base,
    kind: 'decision/answered',
    payload: answeredPayload(id, decision.topic, answer, because),
  });
  const resolved = resolvedPayload(id, decision.topic, resolution);
  return [
    ...answers.valid.map((answer) => answered(answer)),
    ...answers.ignored.map(({ because, ...answer }) => answered(answer, because)),
    ...(resolved ? [{ ...base, kind: 'decision/resolved' as const, payload: resolved }] : []),
  ];
}

function answeredPayload(
  id: string,
  topic: string,
  { verb, argument, reason, by, at }: Answer,
  because: IgnoredBecause | undefined,
): EventPayload<'decision/answered'> {
  return {
    ...{ id, topic, author: by, verb, at, valid: because === undefined },
    ...(argument !== undefined && { argument }),
    ...(reason !== undefined && { reason }),
    ...(because !== undefined && { because }),
  };
}

function resolvedPayload(
  id: string,
  topic: string,
  resolution: Resolution,
): EventPayload<'decision/resolved'> | undefined {
  if (resolution.state === 'open') return undefined;
  if (resolution.state === 'answered') {
    const chosen = resolution.answers.map((answer) => answer.verb);
    return { id, topic, state: 'answered', chosen, by: 'person' };
  }
  const chosen = resolution.state === 'defaulted' ? [resolution.verb] : [];
  return { id, topic, state: resolution.state, chosen, by: 'rule' };
}
