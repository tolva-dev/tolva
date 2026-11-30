import {
  answersTo,
  parseCommands,
  resolve,
  type Answers,
  type Decision,
  type DecisionComment,
  type Resolution,
  type Topic,
} from '@tolva/core';
import type { Forge } from '@tolva/forge';

export interface DecisionState {
  answers: Answers;
  resolution: Resolution;
}

/** The answers in the comments, judged by who may answer, and what the decision comes to now. */
export async function resolveAnswers(
  forge: Forge,
  topic: Topic,
  decision: Decision,
  comments: readonly DecisionComment[],
): Promise<DecisionState> {
  const answers = answersTo(topic, decision, comments, await writersAmong(forge, comments));
  const resolution = resolve(topic, decision, answers.valid, {
    now: new Date().toISOString(),
    ...(decision.version !== undefined && { version: decision.version }),
  });
  return { answers, resolution };
}

/** The authors of `/tolva` commands who have write access to the repository. */
export async function writersAmong(forge: Forge, comments: readonly DecisionComment[]) {
  const authors = [
    ...new Set(
      comments
        .filter((comment) => parseCommands(comment.body).length > 0)
        .map((comment) => comment.author),
    ),
  ];
  const allowed = await Promise.all(authors.map((author) => forge.canWrite(author)));
  return new Set(authors.filter((_, index) => allowed[index]));
}
