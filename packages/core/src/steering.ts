import { isOwn } from './markers.ts';

/** An issue or pull request comment as the forge reports it. */
export interface SteeringComment {
  author: string;
  body: string;
  createdAt: string;
}

/**
 * The comments that may steer tolva: written by people with write access, never tolva's own
 * text. Everything else is context at most.
 */
export function steering<T extends SteeringComment>(
  comments: readonly T[],
  writers: ReadonlySet<string>,
): T[] {
  return comments.filter((comment) => writers.has(comment.author) && !isOwn(comment.body));
}
