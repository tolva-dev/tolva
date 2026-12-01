import { answersTo, type Answer, type Answers, type Decision } from './decisions.ts';
import type { DecisionComment } from './decisions.ts';
import { workTypeTopic } from './topics.ts';

/**
 * The `work-type` decision on a planned issue or a pull request: it has no version, so answers
 * count whenever written.
 */
export function workTypeDecision(number: number, kind: 'issue' | 'pull' = 'issue'): Decision {
  return { topic: workTypeTopic.id, subject: { kind, number } };
}

/** The answers on an issue, and the latest valid one that names a known work type. */
export interface WorkTypeAnswers {
  override?: Answer & { argument: string };
  answers: Answers;
}

/** Pure: a person's choice of work type on an issue or pull request; the latest answer naming a known type wins. */
export function workTypeAnswers(
  decision: Decision,
  comments: readonly DecisionComment[],
  { writers, known }: { writers: ReadonlySet<string>; known: readonly string[] },
): WorkTypeAnswers {
  const answers = answersTo(workTypeTopic, decision, comments, writers);
  const override = answers.valid
    .filter((answer): answer is Answer & { argument: string } =>
      known.includes(answer.argument ?? ''),
    )
    .toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .at(-1);
  return { ...(override && { override }), answers };
}
