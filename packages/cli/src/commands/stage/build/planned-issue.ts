import { readFingerprint, withoutComments } from '@tolva/core';
import type { Issue } from '@tolva/forge';

/** A planned issue as its body reads: the idea and key it is from, its claims and dependencies. */
export interface PlannedIssue {
  issue: Issue;
  idea: number;
  key: string;
  claims: { feature: string; claim: string }[];
  /** The issues it depends on; undefined for a dependency whose issue was not opened yet. */
  dependsOn: (number | undefined)[];
  /** The work type its plan gave it; absent on an issue planned before plans typed items. */
  workType?: string;
  /** The most lines its pull request may add and remove together, from its plan. */
  diffBudget?: number;
}

/** Pure: the branch a planned issue's pull request comes from, one per item. */
export function implementBranch(idea: number, key: string): string {
  return `tolva/build/${idea}-${key}`;
}

/** Pure: whether a branch is a Build implementation branch rather than a feature one. */
export function isImplementBranch(ref: string): boolean {
  return /^tolva\/build\/\d+-/.test(ref);
}

/** Pure: the planned issue `planDraft` wrote, or undefined when its fingerprint is not a plan's. */
export function readPlanned(issue: Issue): PlannedIssue | undefined {
  const match = /^plan\/(\d+)\/([a-z0-9][a-z0-9-]*)$/.exec(readFingerprint(issue.body) ?? '');
  if (!match) return undefined;
  const claims = sectionLines(issue.body, '**Claims to make pass**').flatMap(claimOf);
  const dependsOn = sectionLines(issue.body, '**Depends on**').flatMap(dependencyOf);
  const ids = { issue, idea: Number(match[1]), key: match[2] ?? '' };
  return { ...ids, claims, dependsOn, ...typeOf(issue.body) };
}

/** Pure: the item's own text, without tolva's markers. */
export function plannedText(issue: Issue): string {
  return withoutComments(issue.body).trim();
}

function typeOf(body: string): Pick<PlannedIssue, 'workType' | 'diffBudget'> {
  const typed = /^\*\*Work type:\*\* `([^`]+)` · \*\*Diff budget:\*\* (\d+) lines$/m.exec(body);
  return typed ? { workType: typed[1] ?? '', diffBudget: Number(typed[2]) } : {};
}

/** The list under a heading: its `- ` lines up to the first line that is not one. */
function sectionLines(body: string, heading: string): string[] {
  const start = body.indexOf(heading);
  if (start < 0) return [];
  const lines = body
    .slice(start + heading.length)
    .trim()
    .split('\n');
  const end = lines.findIndex((line) => !line.startsWith('- '));
  return end < 0 ? lines : lines.slice(0, end);
}

function claimOf(line: string): PlannedIssue['claims'] {
  const match = /^- `([a-z0-9][a-z0-9-]*)`: (.+)$/.exec(line.trim());
  return match ? [{ feature: match[1] ?? '', claim: match[2] ?? '' }] : [];
}

function dependencyOf(line: string): PlannedIssue['dependsOn'] {
  if (!line.trim().startsWith('- ')) return [];
  const number = /^- #(\d+)\b/.exec(line.trim())?.[1];
  return [number === undefined ? undefined : Number(number)];
}
