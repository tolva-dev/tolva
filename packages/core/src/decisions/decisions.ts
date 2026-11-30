import { parseCommands, type TolvaCommand } from './commands.ts';
import { fingerprint } from '../signals/fingerprint.ts';

/** A verb a person can answer a decision with. */
export interface DecisionOption {
  verb: string;
  /** `optional`: the first word after the verb is its argument; the rest is the reason. */
  argument?: 'optional';
  /** Wins over every other answer on the version, because stopping is always safe. */
  stops?: boolean;
  /** What tolva does when this option is chosen, for the question people read. */
  summary?: string;
}

/** A kind of decision: its options, who may answer, and what happens without an answer. */
export interface Topic {
  id: string;
  options: readonly DecisionOption[];
  answeredBy: 'writers' | 'owners';
  /** `wait` keeps the decision open; any other verb applies after `afterDays`. */
  default: { verb: string; afterDays?: number };
}

export interface DecisionSubject {
  kind: 'pull' | 'issue' | 'spec' | 'repository' | 'indicator';
  number?: number;
  /** The indicator id, for subjects named rather than numbered. */
  id?: string;
}

/** A question tolva asks people, bound to one version of its subject. */
export interface Decision {
  topic: string;
  subject: DecisionSubject;
  /** A head SHA or a revision; answers given on another version do not count. */
  version?: string;
  /** When the version came to exist; earlier answers do not count. */
  since?: string;
  askedAt?: string;
}

export interface DecisionComment {
  author: string;
  body: string;
  createdAt: string;
}

export interface Answer {
  verb: string;
  argument?: string;
  reason?: string;
  by: string;
  at: string;
}

export type IgnoredBecause = 'not-an-option' | 'no-authority' | 'before-version';

export interface Answers {
  valid: Answer[];
  ignored: (Answer & { because: IgnoredBecause })[];
}

export type Resolution =
  | { state: 'open' }
  | { state: 'answered'; answers: Answer[] }
  | { state: 'defaulted'; verb: string }
  | { state: 'superseded' };

/** Stable across versions, so asking twice is a no-op. */
export function decisionId({ topic, subject }: Decision): string {
  return fingerprint(`decision/${topic}`, subjectText(subject));
}

/** `pull/154`, `issue/9`, `indicator/coverage/line`, or `repository`. */
export function subjectText({ kind, number, id }: DecisionSubject): string {
  const name = number ?? id;
  return name === undefined ? kind : `${kind}/${name}`;
}

/** The answers in the comments, split into those that count and those that do not, with why. */
export function answersTo(
  topic: Topic,
  decision: Decision,
  comments: readonly DecisionComment[],
  authorized: ReadonlySet<string>,
): Answers {
  const judged = comments.flatMap((comment) =>
    parseCommands(comment.body).map((command) => ({
      answer: answerOf(topic, command, comment),
      because: ignoredBecause(topic, decision, command, comment, authorized),
    })),
  );
  return {
    valid: judged.filter((each) => !each.because).map((each) => each.answer),
    ignored: judged.flatMap(({ answer, because }) => (because ? [{ ...answer, because }] : [])),
  };
}

/** What the decision comes to on the current version at `now`. */
export function resolve(
  topic: Topic,
  decision: Decision,
  answers: readonly Answer[],
  { now, version }: { now: string; version?: string },
): Resolution {
  if (decision.version !== undefined && decision.version !== version)
    return { state: 'superseded' };
  const stops = answers.filter((answer) => optionOf(topic, answer.verb)?.stops);
  if (answers.length > 0)
    return { state: 'answered', answers: stops.length > 0 ? stops : [...answers] };
  return overdue(topic, decision, now)
    ? { state: 'defaulted', verb: topic.default.verb }
    : { state: 'open' };
}

/** How to answer, for reports: `/tolva accept [fingerprint]` or `/tolva reject [reason]`. */
export function usage(topic: Topic, argumentName: string): string {
  return topic.options
    .map((option) => `\`/tolva ${option.verb} [${option.argument ? argumentName : 'reason'}]\``)
    .join(' or ');
}

function answerOf(topic: Topic, { verb, words }: TolvaCommand, comment: DecisionComment): Answer {
  const [first, ...rest] = optionOf(topic, verb)?.argument ? words : [undefined, ...words];
  return {
    verb,
    ...(first && { argument: first }),
    ...(rest.length > 0 && { reason: rest.join(' ') }),
    by: comment.author,
    at: comment.createdAt,
  };
}

function ignoredBecause(
  topic: Topic,
  { since, version }: Decision,
  { verb }: TolvaCommand,
  comment: DecisionComment,
  authorized: ReadonlySet<string>,
): IgnoredBecause | undefined {
  if (!optionOf(topic, verb)) return 'not-an-option';
  if (!authorized.has(comment.author)) return 'no-authority';
  const after =
    since === undefined ? version === undefined : Date.parse(comment.createdAt) > Date.parse(since);
  return after ? undefined : 'before-version';
}

function optionOf(topic: Topic, verb: string): DecisionOption | undefined {
  return topic.options.find((option) => option.verb === verb);
}

function overdue({ default: fallback }: Topic, { askedAt }: Decision, now: string): boolean {
  if (fallback.verb === 'wait' || fallback.afterDays === undefined || askedAt === undefined)
    return false;
  return Date.parse(now) - Date.parse(askedAt) >= fallback.afterDays * 86_400_000;
}
