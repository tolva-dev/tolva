import {
  decisionId,
  type Answer,
  type Answers,
  type Decision,
  type IgnoredBecause,
  type Topic,
} from './decisions.ts';
import { withoutComments } from '../outbound/outbound.ts';

/** The fingerprint a decision issue carries: readable topic first, so a channel can find it. */
export function decisionFingerprint(decision: Decision): string {
  return `decision/${decision.topic}/${decisionId(decision)}`;
}

/** The topic a decision issue's fingerprint names, if it is a decision fingerprint. */
export function topicInFingerprint(value: string): string | undefined {
  const [prefix, topic, id] = value.split('/');
  return prefix === 'decision' && topic && id ? topic : undefined;
}

/** The `/tolva <verb> …` line a person posts, or undefined when the verb is not an option. */
export function answerCommand(
  topic: Topic,
  verb: string,
  words: readonly string[],
): string | undefined {
  if (!topic.options.some((option) => option.verb === verb)) return undefined;
  const text = withoutComments([verb, ...words].join(' '))
    .replace(/\s+/g, ' ')
    .trim();
  return `/tolva ${text}`;
}

/** What became of one posted answer: counted, or ignored with why. */
export type AnswerOutcome =
  | { counted: true; answer: Answer }
  | { counted: false; answer: Answer & { because: IgnoredBecause } }
  | undefined;

/** The latest answer matching the posted command, among the valid and the ignored ones. */
export function outcomeOf(answers: Answers, command: string): AnswerOutcome {
  const latest = <T extends Answer>(list: readonly T[]) =>
    list.filter((answer) => commandOf(answer) === command).at(-1);
  const valid = latest(answers.valid);
  const ignored = latest(answers.ignored);
  if (valid && (!ignored || valid.at >= ignored.at)) return { counted: true, answer: valid };
  return ignored && { counted: false, answer: ignored };
}

function commandOf({ verb, argument, reason }: Answer): string {
  return ['/tolva', verb, argument, reason].filter(Boolean).join(' ');
}
