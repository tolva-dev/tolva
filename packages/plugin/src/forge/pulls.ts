import type { Mergeability } from './state.ts';

export interface PullRequestInput {
  head: string;
  base: string;
  title: string;
  body: string;
}

export interface PullRequest {
  number: number;
  url: string;
}

export interface PullRequestDetails extends PullRequest {
  title: string;
  body: string;
  author: string;
  headSha: string;
  headRef: string;
  /** The `owner/name` the head branch lives in: the repository itself, or a fork; empty when gone. */
  headRepo: string;
  baseRef: string;
  /** The base branch's head commit when the forge last computed the pull request. */
  baseSha: string;
  draft: boolean;
  labels: string[];
  mergeability: Mergeability;
  /** Open unless the forge says otherwise. */
  state?: 'open' | 'closed' | 'merged';
  /** When the pull request was opened, as an ISO date, where the forge reports it. */
  createdAt?: string;
}

export interface OpenPullRequest {
  number: number;
  headSha: string;
  headRef: string;
  /** The `owner/name` the head branch lives in, where the forge reports it; unknown counts as a fork. */
  headRepo?: string;
  draft: boolean;
  /** When the pull request was opened, as an ISO date, where the forge reports it. */
  createdAt?: string;
}

export interface ClosedPullRequest {
  number: number;
  headRef: string;
  /** The `owner/name` the head branch lived in, where the forge reports it; unknown counts as a fork. */
  headRepo?: string;
  title?: string;
  body: string;
  merged: boolean;
  closedAt: string;
  author?: string;
  /** The commit a merge left on the base branch. */
  mergeCommit?: string;
  /** The pull request this one reverts, when the forge recognizes it as a revert. */
  reverts?: number;
}

export interface MergeResult {
  merged: boolean;
  sha?: string;
  message: string;
}

export interface CompareFile {
  filename: string;
  patch?: string;
}

/** A release on the forge: a tag at a commit, with a title and notes. */
export interface ReleaseInput {
  tag: string;
  sha: string;
  title: string;
  body: string;
}
