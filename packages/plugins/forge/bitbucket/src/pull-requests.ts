import type {
  ClosedPullRequest,
  Mergeability,
  OpenPullRequest,
  PullRequestDetails,
} from '@tolva/forge';
import { labelsOf, withoutLabels } from './labels.ts';

interface Endpoint {
  branch: { name: string };
  commit: { hash: string } | null;
  repository: { full_name: string } | null;
}

export interface PullRequestResponse {
  id: number;
  title: string;
  description: string | null;
  state: 'OPEN' | 'MERGED' | 'DECLINED' | 'SUPERSEDED';
  author: { nickname?: string } | null;
  source: Endpoint;
  destination: Endpoint;
  draft?: boolean;
  merge_commit?: { hash: string } | null;
  created_on?: string;
  updated_on?: string;
  links: { html: { href: string } };
  participants?: Participant[];
}

export interface Participant {
  user: { nickname?: string } | null;
  approved: boolean;
  state?: 'approved' | 'changes_requested' | null;
}

/** Diffstat entries in these states are conflicts Bitbucket found merging the two branches. */
const conflicts = new Set(['merge conflict', 'local deleted', 'remote deleted']);

/**
 * Bitbucket reports no mergeability; an open pull request whose diffstat shows a conflict is
 * `conflict`, any other open one `clean`, since Bitbucket neither requires an up-to-date branch nor
 * says which merge checks block it. A closed one is `blocked`.
 */
export function mergeabilityOf(
  state: PullRequestResponse['state'],
  statuses: string[],
): Mergeability {
  if (state !== 'OPEN') return 'blocked';
  return statuses.some((status) => conflicts.has(status)) ? 'conflict' : 'clean';
}

/** The full hashes of the pull request's head and base, which Bitbucket abbreviates. */
export interface Hashes {
  head: string;
  base: string;
}

export function toDetails(
  pr: PullRequestResponse,
  hashes: Hashes,
  mergeability: Mergeability,
): PullRequestDetails {
  return {
    number: pr.id,
    url: pr.links.html.href,
    title: pr.title,
    body: withoutLabels(pr.description),
    author: pr.author?.nickname ?? '',
    headSha: hashes.head,
    headRef: pr.source.branch.name,
    headRepo: pr.source.repository?.full_name ?? '',
    baseRef: pr.destination.branch.name,
    baseSha: hashes.base,
    draft: Boolean(pr.draft),
    labels: labelsOf(pr.description),
    mergeability,
    state: stateOf(pr.state),
    ...(pr.created_on && { createdAt: iso(pr.created_on) }),
  };
}

export function toOpen(pr: PullRequestResponse, head: string, slug: string): OpenPullRequest {
  return {
    number: pr.id,
    headSha: head,
    headRef: pr.source.branch.name,
    ...(sameRepository(pr, slug) && { headRepo: slug }),
    draft: Boolean(pr.draft),
    ...(pr.created_on && { createdAt: iso(pr.created_on) }),
  };
}

/** A declined or merged pull request, with the one it reverts when Bitbucket's Revert made it. */
export function closedOf(
  pr: PullRequestResponse,
  slug: string,
  mergeCommit?: string,
): ClosedPullRequest {
  const merged = pr.state === 'MERGED';
  const reverts = revertedBy(pr);
  return {
    number: pr.id,
    headRef: pr.source.branch.name,
    ...(sameRepository(pr, slug) && { headRepo: slug }),
    title: pr.title,
    body: withoutLabels(pr.description),
    merged,
    closedAt: iso(pr.updated_on ?? pr.created_on ?? ''),
    author: pr.author?.nickname ?? '',
    ...(merged && mergeCommit && { mergeCommit }),
    ...(reverts !== undefined && { reverts: Number(reverts) }),
  };
}

/** The pull request a revert names, as `Revert "…" (pull request #3)`. */
function revertedBy(pr: PullRequestResponse): string | undefined {
  if (!/^Revert\b/i.test(pr.title)) return undefined;
  return /pull request #(\d+)/i.exec(`${pr.title}\n${pr.description ?? ''}`)?.[1];
}

/** Bitbucket's times carry microseconds and an offset; as tolva's ISO times. */
export function iso(time: string): string {
  const parsed = Date.parse(time);
  return Number.isNaN(parsed) ? time : new Date(parsed).toISOString();
}

function sameRepository(pr: PullRequestResponse, slug: string): boolean {
  return pr.source.repository?.full_name?.toLowerCase() === slug.toLowerCase();
}

function stateOf(state: PullRequestResponse['state']): 'open' | 'closed' | 'merged' {
  if (state === 'MERGED') return 'merged';
  return state === 'OPEN' ? 'open' : 'closed';
}
