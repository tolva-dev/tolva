import {
  decisionId,
  subjectText,
  type Answer,
  type Answers,
  type Decision,
  type IgnoredBecause,
  type Resolution,
  type Topic,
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

/** Where and how a decision was asked; `where` is the issue or pull request people answer on. */
export interface Asking {
  question: string;
  where: string;
}

/** `decision/asked` for a decision tolva just asked; a subject events cannot name is the repository. */
export function askedEvent(
  repo: string,
  decision: Decision,
  topic: Topic,
  asking: Asking,
): EventDraft {
  const { subject } = decision;
  return {
    repo,
    subject: subject.kind === 'indicator' ? { kind: 'repository' } : subject,
    version: decision.version ?? null,
    kind: 'decision/asked',
    payload: {
      ...{ id: decisionId(decision), topic: topic.id, about: subjectText(subject) },
      ...{ ...asking, options: topic.options.map((option) => option.verb), default: topic.default },
    },
  };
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
