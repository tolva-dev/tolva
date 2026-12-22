import {
  answersTo,
  decisionEvents,
  parseCommands,
  resolve,
  type Answers,
  type Decision,
  type DecisionComment,
  type EventDraft,
  type Resolution,
  type Topic,
} from '@tolva/core';
import { slugOf, type ForgeView } from '@tolva/forge';

export interface DecisionState {
  answers: Answers;
  resolution: Resolution;
  /** Every answer, valid or ignored, and the resolution, as run log events. */
  events: EventDraft[];
}

/** The answers in the comments, judged by who may answer, and what the decision comes to now. */
export async function resolveAnswers(
  forge: ForgeView,
  topic: Topic,
  decision: Decision,
  comments: readonly DecisionComment[],
): Promise<DecisionState> {
  const answers = answersTo(topic, decision, comments, await writersAmong(forge, comments));
  const resolution = resolve(topic, decision, answers.valid, {
    now: new Date().toISOString(),
    ...(decision.version !== undefined && { version: decision.version }),
  });
  const events = decisionEvents(slugOf(forge.repo), decision, answers, resolution);
  return { answers, resolution, events };
}

/** The authors of `/tolva` commands who have write access to the repository. */
export async function writersAmong(forge: ForgeView, comments: readonly DecisionComment[]) {
  return authorsWhoWrite(
    forge,
    comments.filter((comment) => parseCommands(comment.body).length > 0),
  );
}

/** The authors of any of the comments who have write access to the repository. */
export async function authorsWhoWrite(forge: ForgeView, comments: readonly DecisionComment[]) {
  const authors = [...new Set(comments.map((comment) => comment.author))];
  const allowed = await Promise.all(authors.map((author) => forge.canWrite(author)));
  return new Set(authors.filter((_, index) => allowed[index]));
}
