import type { Classification } from '@tolva/core';

/** The work type a report shows: how it was classified, and the recipe that does it. */
export interface TypedPull {
  classification: Classification;
  recipe: string;
}

/** Pure: one line with the pull request's work type, why, and how a person changes it. */
export function workTypeLine(typed: TypedPull | undefined): string {
  const hint = '`/tolva type <work-type>` on this pull request';
  if (!typed) return `**Work type** none · ${hint} sets one`;
  const { workType, source, reason } = typed.classification;
  return `**Work type** \`${workType}\` (${source}: ${reason}) · ${hint} changes it`;
}
