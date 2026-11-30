import { readDiscussion } from '@tolva/core';
import { specRevision, type RoundResult } from './verdict.ts';

export type SpecDraft = NonNullable<RoundResult['specDraft']>;

/**
 * Pure: the spec draft an idea's running summary records, read back from the text tolva wrote,
 * only when it digests to the revision the body's mark names: an edited summary reads as none.
 */
export function recordedSpec(body: string): { draft: SpecDraft; spec: string } | undefined {
  const { mark, summary } = readDiscussion(body);
  const draft = specDraftIn(summary);
  const spec = mark?.spec;
  if (!draft || !spec || specRevision(draft) !== spec) return undefined;
  return { draft, spec };
}

/** Pure: the spec draft section of a running summary, as `runningSummary` lays it out. */
export function specDraftIn(summary: string): SpecDraft | undefined {
  const start = summary.search(/^\*\*Spec draft\*\* · revision `[0-9a-f]+`$/m);
  if (start < 0) return undefined;
  const section = summary.slice(summary.indexOf('\n\n', start) + 2);
  const parts = sectionPattern.exec(section);
  if (!parts) return undefined;
  const [, goal = '', scope = '', nonGoals = '', claims = ''] = parts;
  return { goal, scope, nonGoals, acceptanceClaims: claimsIn(claims) };
}

const sectionPattern =
  /^Goal: ([\s\S]*?)\n\nScope: ([\s\S]*?)\n\nNon-goals: ([\s\S]*?)\n\nAcceptance claims:\n\n([\s\S]*)$/;

function claimsIn(text: string): SpecDraft['acceptanceClaims'] {
  return text.split('\n').flatMap((line) => {
    const [, feature, claim] = /^- `([a-z0-9][a-z0-9-]*)`: (.+)$/.exec(line) ?? [];
    return feature && claim ? [{ feature, claim }] : [];
  });
}
