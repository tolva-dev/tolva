import { replanLabel } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { plannedIssues } from './plan-issues.ts';
import { readPlanned, type PlannedIssue } from './planned-issue.ts';

/** An idea's issues from an earlier plan that a new plan must account for. */
export interface EarlierItems {
  /** Merged: closed without going over budget; their claims already hold. */
  done: { key: string; title: string; claims: PlannedIssue['claims'] }[];
  /** Over their diff budget: the new plan splits them under new keys. */
  over: { key: string; title: string; diffBudget?: number | undefined }[];
}

/** Pure: the idea's earlier planned issues that merged, and those that went over budget. */
export function earlierItems(idea: number, labeled: readonly Issue[]): EarlierItems {
  const read = [...plannedIssues(idea, labeled).values()].flatMap((issue) => {
    const planned = readPlanned(issue);
    return planned ? [{ issue, planned }] : [];
  });
  const replanned = ({ issue }: (typeof read)[number]) => issue.labels.includes(replanLabel);
  return {
    done: read
      .filter((each) => each.issue.state === 'closed' && !replanned(each))
      .map(({ issue, planned }) => ({
        key: planned.key,
        title: issue.title,
        claims: planned.claims,
      })),
    over: read
      .filter((each) => each.issue.state === 'open' && replanned(each))
      .map(({ issue, planned }) => ({
        key: planned.key,
        title: issue.title,
        diffBudget: planned.diffBudget,
      })),
  };
}

/** Pure: the earlier items as attached text, or undefined when there are none. */
export function earlierText({ done, over }: EarlierItems): string | undefined {
  const lines = [
    ...done.map(({ key, title }) => `- \`${key}\` (merged): ${title}`),
    ...over.map(
      ({ key, title, diffBudget }) =>
        `- \`${key}\` (over its budget of ${diffBudget ?? '?'} lines): ${title}`,
    ),
  ];
  return lines.length > 0 ? lines.join('\n') : undefined;
}
