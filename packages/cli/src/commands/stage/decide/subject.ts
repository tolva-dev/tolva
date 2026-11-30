import {
  readFingerprint,
  topicInFingerprint,
  topicOf,
  verdictTopic,
  type Subject,
  type Topic,
  type WriteExpected,
} from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import { CliError } from '../../../runtime/cli/errors.ts';
import { resolveAnswers, type DecisionState } from '../../../runtime/stage/answers.ts';
import { readVerdict } from '../../../runtime/stage/overrides.ts';

/** The decision open on a pull request or issue: its topic, and how to read its answers. */
export interface OpenDecision {
  topic: Topic;
  subject: Subject;
  /** The version an answer is bound to: the head for a verdict. */
  expected: WriteExpected;
  read(): Promise<DecisionState>;
}

/**
 * The verdict decision on a pull request's head, or the decision a decision issue asks, whose topic
 * is a built-in one or one of the registered `topics`.
 */
export async function openDecision(
  forge: ForgeView,
  number: number,
  topics: readonly Topic[] = [],
): Promise<OpenDecision> {
  const subject = await forge.issue(number);
  if (subject.state !== 'open') throw new CliError(`#${number} is closed; it asks nothing now`);
  return subject.pull ? verdictOn(forge, number) : askedBy(forge, number, subject.body, topics);
}

async function verdictOn(forge: ForgeView, number: number): Promise<OpenDecision> {
  const { headSha } = await forge.pullRequest(number);
  return {
    topic: verdictTopic,
    subject: { kind: 'pull', number },
    expected: { head: headSha },
    read: () => readVerdict(forge, number, headSha),
  };
}

function askedBy(
  forge: ForgeView,
  number: number,
  body: string,
  topics: readonly Topic[],
): OpenDecision {
  const id = topicInFingerprint(readFingerprint(body) ?? '');
  const topic = id === undefined ? undefined : topicOf(id, topics);
  if (!topic) throw new CliError(`issue #${number} asks no decision tolva knows`);
  const decision = { topic: topic.id, subject: { kind: 'issue' as const, number } };
  return {
    topic,
    subject: decision.subject,
    expected: {},
    read: async () => resolveAnswers(forge, topic, decision, await forge.issueComments(number)),
  };
}
