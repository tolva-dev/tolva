import type { ModelFinding } from '@tolva/plugin';
import { reviewFindingFingerprint } from './finding-fingerprints.ts';

/** What one panel member said of a finding; `unverified` when it could not answer. */
export type MemberVerdict = 'confirmed' | 'refuted' | 'unverified';

/** What the panel says of a finding: its members agreed, split (`disputed`), or none answered. */
export type PanelVerdict = MemberVerdict | 'disputed';

/**
 * Pure: the panel's verdict on one finding from its members' verdicts: unanimous among the members
 * that answered, `disputed` when they split, `unverified` when none answered. Only a confirmed
 * finding counts as a finding; a disputed one asks a person instead of blocking.
 */
export function panelVerdict(verdicts: readonly MemberVerdict[]): PanelVerdict {
  const answered = new Set(verdicts.filter((verdict) => verdict !== 'unverified'));
  if (answered.size === 0) return 'unverified';
  return answered.size === 1 ? ([...answered][0] as MemberVerdict) : 'disputed';
}

/**
 * Pure: the findings of several reviewers as one list, deduplicated by their fingerprint (path and
 * normalized title); the first report of each is kept, in the reviewers' order.
 */
export function mergeFindings(lists: readonly (readonly ModelFinding[])[]): ModelFinding[] {
  const all = lists.flat();
  const keys = all.map((finding) => reviewFindingFingerprint(finding.path, finding.title));
  return all.filter((_, index) => keys.indexOf(keys[index] as string) === index);
}
