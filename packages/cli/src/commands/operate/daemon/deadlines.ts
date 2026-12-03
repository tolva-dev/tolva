import type { WorkKind } from '@tolva/core';
import { usesAgent, usesWorktree } from './limits.ts';

/** Minutes per kind the owner sets in `scheduler.deadlines`. */
export type Deadlines = Partial<Record<WorkKind, number>>;

/** Two hours for items that call a model or check out a worktree; half an hour for the rest. */
export function defaultDeadlineMinutes(kind: WorkKind): number {
  return usesAgent(kind) || usesWorktree(kind) ? 120 : 30;
}

/** How long an item of the kind may run before the daemon reports it stuck, in milliseconds. */
export function deadlineOf(kind: WorkKind, owner: Deadlines | undefined): number {
  return (owner?.[kind] ?? defaultDeadlineMinutes(kind)) * 60_000;
}
