import type { FeatureStatus } from '@tolva/core';
import type { PullRequest } from '@tolva/forge';

/** What `feature:propose` and `feature:retire` did: the pull request they opened, or why not. */
export interface FeaturePullResult {
  id: string;
  branch: string;
  base: string;
  /** The feature's status once the pull request merges. */
  status: FeatureStatus;
  /** The claims the pull request adds, or the feature's claims when it retires it. */
  claims: string[];
  alreadyOpen: boolean;
  pullRequest?: PullRequest;
  reason?: string;
}

export function renderFeaturePull(result: FeaturePullResult): string {
  const { id, branch, status, pullRequest, reason } = result;
  if (result.alreadyOpen) return `A pull request for ${id} is already open: ${pullRequest?.url}`;
  if (reason) return `Nothing was opened for ${id}: ${reason}`;
  const next = pullRequest
    ? `Opened ${pullRequest.url}`
    : `Would open a pull request from ${branch}`;
  return `${next}: ${id} becomes ${status} once merged.`;
}
