import {
  asksIdeaDecision,
  asksSpecDecision,
  discussingLabel,
  ideaDecision,
  ideaLabel,
  ideaTopic,
  readFingerprint,
  specDecision,
  specTopic,
  topicInFingerprint,
  topicOf,
  verdictTopic,
  type Subject,
  type Topic,
  type WriteExpected,
} from '@tolva/core';
import type { ForgeView, IssueDetails } from '@tolva/forge';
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
 * The verdict decision on a pull request's head, the `idea` decision on a triaged idea, the `spec`
 * decision on an idea in Build discussion, or the decision a decision issue asks, whose topic is a
 * built-in one or one of the registered `topics`.
 */
export async function openDecision(
  forge: ForgeView,
  number: number,
  topics: readonly Topic[] = [],
): Promise<OpenDecision> {
  const subject = await forge.issue(number);
  if (subject.state !== 'open') throw new CliError(`#${number} is closed; it asks nothing now`);
  if (subject.pull) return verdictOn(forge, number);
  if (asksSpecDecision(subject.labels, subject.body)) return specOn(forge, subject);
  const idea = [ideaLabel, discussingLabel].some((label) => subject.labels.includes(label));
  return readFingerprint(subject.body) === undefined && idea
    ? ideaOn(forge, subject)
    : askedBy(forge, number, subject.body, topics);
}

/** An idea in discussion asks the `spec` decision once tolva has taken a round on it. */
function specOn(forge: ForgeView, { number, body }: IssueDetails): OpenDecision {
  const subject = { kind: 'issue' as const, number };
  const read = async () => {
    const comments = await forge.issueComments(number, 'issue');
    return resolveAnswers(forge, specTopic, specDecision(number, body, comments), comments);
  };
  return { topic: specTopic, subject, expected: {}, read };
}

/** A triaged idea asks the `idea` decision until it is in discussion; its labels say which. */
function ideaOn(forge: ForgeView, { number, labels }: IssueDetails): OpenDecision {
  if (!asksIdeaDecision(labels))
    throw new CliError(`idea #${number} asks nothing now: it is not triaged, or already discussed`);
  const subject = { kind: 'issue' as const, number };
  const read = async () => {
    const comments = await forge.issueComments(number, 'issue');
    return resolveAnswers(forge, ideaTopic, ideaDecision(number, comments), comments);
  };
  return { topic: ideaTopic, subject, expected: {}, read };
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
    read: async () =>
      resolveAnswers(forge, topic, decision, await forge.issueComments(number, 'issue')),
  };
}
