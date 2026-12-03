import { discussingLabel, ideaLabel, triageLabels } from '../flow/labels.ts';
import { isOwn } from '../outbound/markers.ts';
import type { Decision, DecisionComment } from './decisions.ts';
import { ideaTopic } from './topics.ts';

/**
 * Whether an issue with these labels asks the `idea` decision: a triaged idea (it carries a triage
 * label) that is not in discussion yet. A parked idea still asks it.
 */
export function asksIdeaDecision(labels: readonly string[]): boolean {
  return (
    labels.includes(ideaLabel) &&
    !labels.includes(discussingLabel) &&
    Object.values(triageLabels).some((label) => labels.includes(label))
  );
}

/**
 * The `idea` decision on an idea's issue. Answers count once written after tolva's latest comment
 * there: the triage comment, or what tolva said when it applied the last answer.
 */
export function ideaDecision(number: number, comments: readonly DecisionComment[]): Decision {
  const since = lastOwnAt(comments);
  return { topic: ideaTopic.id, subject: { kind: 'issue', number }, ...(since && { since }) };
}

/** When tolva last commented among these comments; undefined when it never did. */
export function lastOwnAt(comments: readonly DecisionComment[]): string | undefined {
  return comments
    .filter((comment) => isOwn(comment.body))
    .map((comment) => comment.createdAt)
    .toSorted()
    .at(-1);
}
