import {
  featuresGoalLabel,
  isDiscussing,
  isOwn,
  lastOwnAt,
  plannedLabel,
  readDiscussion,
  type DecisionComment,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';

/** At most this many ideas take a round per run; the rest wait for the next one. */
export const roundsPerRun = 3;

/** Pure: the open ideas Build discusses, oldest first, or only `only` when one is named. */
export function discussedIdeas(open: readonly Issue[], only?: number): Issue[] {
  return open
    .filter((idea) => idea.state === 'open' && isDiscussing(idea.labels))
    .filter((idea) => only === undefined || idea.number === only)
    .toSorted((a, b) => a.number - b.number);
}

/** Pure: the open ideas whose features are `goal` and that are not planned yet, oldest first. */
export function goalIdeas(open: readonly Issue[], only?: number): Issue[] {
  return open
    .filter((idea) => idea.state === 'open' && idea.labels.includes(featuresGoalLabel))
    .filter((idea) => !idea.labels.includes(plannedLabel))
    .filter((idea) => only === undefined || idea.number === only)
    .toSorted((a, b) => a.number - b.number);
}

/** Pure: what people wrote after tolva last commented: the input of the next round. */
export function peopleSince(comments: readonly DecisionComment[]): DecisionComment[] {
  const since = lastOwnAt(comments);
  return comments.filter(
    (comment) =>
      !isOwn(comment.body) &&
      (since === undefined || Date.parse(comment.createdAt) > Date.parse(since)),
  );
}

/**
 * Pure: whether the idea is due a round: it never had one, or someone with write access wrote
 * since the last. Comments from others are context, never a reason to call a model.
 */
export function roundDue(
  idea: Issue,
  comments: readonly DecisionComment[],
  writers: ReadonlySet<string>,
): boolean {
  if ((readDiscussion(idea.body).mark?.round ?? 0) === 0) return true;
  return peopleSince(comments).some((comment) => writers.has(comment.author));
}
