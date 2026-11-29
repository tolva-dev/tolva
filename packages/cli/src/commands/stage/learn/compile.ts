import { parseImproveMarker } from '../improve/marker.ts';
import { branchPrefix } from '../improve/select.ts';

export const learnBranch = 'tolva/learn/improve';

export interface ClosedPull {
  number: number;
  headRef: string;
  body: string;
  merged: boolean;
  closedAt: string;
}

export interface IgnoreEntry {
  rule?: string | undefined;
  fingerprint?: string | undefined;
  reason?: string | undefined;
}

/** Turns improvements closed unmerged since the last learn pull request into ignore entries. */
export function lessonsFrom(closed: ClosedPull[], ignore: IgnoreEntry[]): IgnoreEntry[] {
  const since = Math.max(
    0,
    ...closed
      .filter((pull) => pull.headRef === learnBranch)
      .map((pull) => Date.parse(pull.closedAt)),
  );
  const declined = closed.flatMap((pull) => {
    const marker =
      pull.headRef.startsWith(branchPrefix) && !pull.merged && Date.parse(pull.closedAt) > since
        ? parseImproveMarker(pull.body)
        : undefined;
    return marker ? [{ ...marker, number: pull.number }] : [];
  });
  const rules = [...new Set(declined.map((pull) => pull.rule))];
  return rules
    .flatMap((rule) =>
      lessonFor(
        rule,
        declined.filter((pull) => pull.rule === rule),
      ),
    )
    .filter((entry) => !known(entry, ignore));
}

function lessonFor(
  rule: string,
  pulls: { number: number; fingerprints: string[] }[],
): IgnoreEntry[] {
  const numbers = pulls.map((pull) => `#${pull.number}`).join(', ');
  if (pulls.length > 1) return [{ rule, reason: `improvements closed unmerged: ${numbers}` }];
  const fingerprints = [...new Set(pulls.flatMap((pull) => pull.fingerprints))];
  return fingerprints.map((fingerprint) => ({
    rule,
    fingerprint,
    reason: `improvement closed unmerged: ${numbers}`,
  }));
}

function known(entry: IgnoreEntry, ignore: IgnoreEntry[]): boolean {
  return ignore.some((each) =>
    each.fingerprint ? each.fingerprint === entry.fingerprint : each.rule === entry.rule,
  );
}
