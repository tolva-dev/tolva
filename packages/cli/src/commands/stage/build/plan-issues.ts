import { plannedLabel, readFingerprint } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import type { IssueDraft } from '../../../runtime/issues/issues.ts';
import type { PlanItem } from './plan-summary.ts';

/** Pure: the fingerprint of the issue planned for `key` of an idea's plan. */
export function planFingerprint(idea: number, key: string): string {
  return `plan/${idea}/${key}`;
}

/** Pure: the issues already planned for the idea, by item key, an open one before a closed one. */
export function plannedIssues(idea: number, labeled: readonly Issue[]): Map<string, Issue> {
  const prefix = planFingerprint(idea, '');
  const ordered = labeled.toSorted(
    (a, b) => Number(a.state === 'open') - Number(b.state === 'open'),
  );
  return new Map(
    ordered.flatMap((issue) => {
      const fingerprint = readFingerprint(issue.body);
      return fingerprint?.startsWith(prefix) ? [[fingerprint.slice(prefix.length), issue]] : [];
    }),
  );
}

/** Pure: the planned issue of one item: its body, claims, dependencies, and the idea it is from. */
export function planDraft(
  idea: number,
  { revision, item }: { revision: string; item: PlanItem },
  numbers: ReadonlyMap<string, number>,
): IssueDraft {
  const claims = item.featureClaims.map(({ feature, claim }) => `- \`${feature}\`: ${claim}`);
  const after = item.dependsOn.map((key) => dependency(key, numbers.get(key)));
  const body = [
    `Planned from #${idea} (plan revision \`${revision}\`): one pull request, which closes this ` +
      'issue once it merges.',
    item.body,
    typeLine(item),
    ['**Claims to make pass**', '', ...(claims.length > 0 ? claims : ['_None._'])].join('\n'),
    ...(after.length > 0 ? [['**Depends on**', '', ...after].join('\n')] : []),
    `Refs #${idea}`,
  ].filter(Boolean);
  const fingerprint = planFingerprint(idea, item.key);
  return { fingerprint, title: item.title, body: body.join('\n\n'), labels: [plannedLabel] };
}

function typeLine({ workType, diffBudget }: PlanItem): string {
  if (workType === undefined || diffBudget === undefined) return '';
  return `**Work type:** \`${workType}\` · **Diff budget:** ${diffBudget} lines`;
}

function dependency(key: string, number: number | undefined): string {
  return number === undefined ? `- \`${key}\` (not opened yet)` : `- #${number} (\`${key}\`)`;
}
