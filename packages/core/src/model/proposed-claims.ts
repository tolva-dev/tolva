import { checkDraftedCases, plainCommandIssue, type DraftedCase } from './drafted-cases.ts';
import type { ClaimCase } from './claim-cases.ts';
import { featureTitle } from './feature-edit.ts';
import type { Feature } from './features.ts';

/** A claim an agent proposed for behavior no claim states, with its case, before code checks it. */
export type ProposedClaim = DraftedCase & { title: string | null };

/** The claims proposed for one feature, all `goal`: an existing goal feature or a new one. */
export interface ClaimProposal {
  feature: string;
  /** Whether the feature is new, so its file is written whole. */
  created: boolean;
  title: string;
  claims: string[];
  cases: ClaimCase[];
}

export interface CheckedProposals {
  proposals: ClaimProposal[];
  /** Each proposed claim left out, with why. */
  rejected: string[];
}

/**
 * Pure: the proposed claims kept, per feature. A claim goes to a `goal` feature or a new one, never
 * to an `invariant` one, where it would be enforced on merge; it is one line, new to its feature,
 * and its command one plain local line. Features an open proposal covers are left to it.
 */
export function checkProposedClaims(
  known: readonly Pick<Feature, 'id' | 'status' | 'claims'>[],
  drafted: readonly ProposedClaim[],
  covered: (feature: string) => boolean,
): CheckedProposals {
  const checked = drafted.map((draft, index) => ({
    draft,
    issue: proposalIssue(known, draft, covered) ?? repeated(drafted, index),
  }));
  const kept = checked.flatMap(({ draft, issue }) => (issue ? [] : [draft]));
  return {
    proposals: [...Map.groupBy(kept, (draft) => draft.feature)].map(([id, drafts]) =>
      proposalOf(id, drafts, known),
    ),
    rejected: checked.flatMap(({ draft, issue }) =>
      issue ? [`${draft.feature}: "${draft.claim}": ${issue}`] : [],
    ),
  };
}

const maxClaim = 300;
const maxTitle = 80;

function proposalIssue(
  known: readonly Pick<Feature, 'id' | 'status' | 'claims'>[],
  draft: ProposedClaim,
  covered: (feature: string) => boolean,
): string | undefined {
  const existing = known.find((feature) => feature.id === draft.feature);
  if (covered(draft.feature)) return 'an open proposal covers the feature';
  if (existing && existing.status !== 'goal')
    return `the feature is ${existing.status}; claims are proposed to goal or new features`;
  if (existing?.claims.includes(draft.claim.trim())) return 'the feature already claims it';
  return claimIssue(draft.claim) ?? plainCommandIssue(draft.run);
}

function claimIssue(claim: string): string | undefined {
  if (claim.trim() === '') return 'an empty claim';
  if (/[\r\n]/.test(claim)) return 'a claim over several lines';
  return claim.length > maxClaim ? `a claim longer than ${maxClaim} characters` : undefined;
}

function repeated(drafted: readonly ProposedClaim[], index: number): string | undefined {
  const { feature, claim } = drafted[index] as ProposedClaim;
  const first = drafted.findIndex((d) => d.feature === feature && d.claim.trim() === claim.trim());
  return first < index ? 'proposed twice' : undefined;
}

function proposalOf(
  id: string,
  drafts: readonly ProposedClaim[],
  known: readonly Pick<Feature, 'id'>[],
): ClaimProposal {
  const claims = drafts.map((draft) => draft.claim.trim());
  const trimmed = drafts.map((draft) => ({ ...draft, claim: draft.claim.trim() }));
  const created = !known.some((feature) => feature.id === id);
  const { cases } = checkDraftedCases({ id, claims }, trimmed);
  return { feature: id, created, title: titleOf(id, drafts), claims, cases };
}

function titleOf(id: string, drafts: readonly ProposedClaim[]): string {
  const title = drafts.find((draft) => draft.title?.trim())?.title?.trim() ?? '';
  return title && !/[\r\n]/.test(title) && title.length <= maxTitle ? title : featureTitle(id);
}
