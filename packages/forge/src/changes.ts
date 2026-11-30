/** Where the last look at a repository's changes ended; only the forge that made it reads it. */
export type ChangeCursor = string;

/**
 * Why a subject is worth reading again. A trigger only says "look"; what to do comes from reading:
 * a pull request updated or opened (`head` when its head moved), checks finished on a head, a
 * comment written, or the default branch moved.
 */
export type ChangeTrigger =
  | { kind: 'pull-updated'; number: number; head: boolean }
  | { kind: 'checks-completed'; number: number }
  | { kind: 'comment'; number: number; body: string; at: string }
  | { kind: 'base-moved'; sha: string };

/** What changed in a repository since a cursor, and the cursor to pass next time. */
export interface RepoChanges {
  cursor: ChangeCursor;
  triggers: ChangeTrigger[];
}

/**
 * The forge capability behind event triggers: cheap conditional reads that name only what changed.
 * The first call, without a cursor, only takes a baseline and reports nothing.
 */
export interface ChangeFeed {
  changes(cursor: ChangeCursor | undefined): Promise<RepoChanges>;
}
