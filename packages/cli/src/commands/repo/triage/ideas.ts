import { discussingLabel, triageLabels } from '@tolva/core';
import type { Issue } from '@tolva/forge';

/** At most this many ideas are triaged per run; the rest wait for the next one. */
export const triagePerRun = 5;

/** The marks of a triaged idea: a triage label, or the discussion an owner already started. */
const triagedMarks: readonly string[] = [...Object.values(triageLabels), discussingLabel];

/** Pure: the open ideas without a triage mark, oldest first. */
export function untriagedIdeas(ideas: readonly Issue[]): Issue[] {
  return ideas
    .filter((idea) => idea.state === 'open' && !isTriaged(idea))
    .toSorted((a, b) => a.number - b.number);
}

export function isTriaged(idea: Issue): boolean {
  return idea.labels.some((label) => triagedMarks.includes(label));
}

/** The ideas this run triages and the ones it leaves for later. */
export function splitRun(ordered: readonly Issue[], limit = triagePerRun) {
  return { now: ordered.slice(0, limit), later: ordered.slice(limit) };
}
