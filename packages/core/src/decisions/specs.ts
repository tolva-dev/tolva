import { discussingLabel, parkedLabel, specApprovedLabel } from '../flow/labels.ts';
import { readDiscussion } from '../outbound/discussion.ts';
import type { Decision, DecisionComment } from './decisions.ts';
import { lastOwnAt } from './ideas.ts';
import { specTopic } from './topics.ts';

/** Whether Build discusses an idea with these labels: in discussion, neither parked nor approved. */
export function isDiscussing(labels: readonly string[]): boolean {
  return (
    labels.includes(discussingLabel) &&
    !labels.includes(parkedLabel) &&
    !labels.includes(specApprovedLabel)
  );
}

/** Whether a discussed idea asks the `spec` decision: once tolva has taken a round on it. */
export function asksSpecDecision(labels: readonly string[], body: string): boolean {
  return isDiscussing(labels) && (readDiscussion(body).mark?.round ?? 0) > 0;
}

/**
 * The `spec` decision on a discussed idea, bound to the spec revision its body records when there
 * is a draft. Answers count once written after tolva's latest comment there: the last round's.
 */
export function specDecision(
  number: number,
  body: string,
  comments: readonly DecisionComment[],
): Decision {
  const since = lastOwnAt(comments);
  const version = readDiscussion(body).mark?.spec;
  return {
    topic: specTopic.id,
    subject: { kind: 'issue', number },
    ...(version && { version }),
    ...(since && { since }),
  };
}
