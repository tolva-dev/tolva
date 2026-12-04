import type {
  ClosedPullRequest,
  OpenPullRequest,
  PullRequest,
  PullRequestDetails,
  PullRequestInput,
} from '@tolva/forge';
import type { Request } from './client.ts';
import {
  closedOf,
  sameProject,
  toDetails,
  toOpen,
  type MergeRequestResponse,
} from './merge-requests.ts';

const toPullRequest = (mr: { iid: number; web_url: string }): PullRequest => ({
  number: mr.iid,
  url: mr.web_url,
});

export async function findOpen(request: Request, head: string): Promise<PullRequest | undefined> {
  const branch = encodeURIComponent(head);
  const open = await request<MergeRequestResponse[]>(
    'GET',
    `/merge_requests?state=opened&source_branch=${branch}&per_page=1`,
  );
  return open[0] && toPullRequest(open[0]);
}

export async function createMergeRequest(
  request: Request,
  input: PullRequestInput,
): Promise<PullRequest> {
  const { head, base, title, body } = input;
  const mr = await request<MergeRequestResponse>('POST', '/merge_requests', {
    source_branch: head,
    target_branch: base,
    title,
    description: body,
  });
  return toPullRequest(mr);
}

/** The merge request; a fork's path is read from its project, empty when it is gone. */
export async function details(
  request: Request,
  project: Request,
  slug: string,
  number: number,
): Promise<PullRequestDetails> {
  const mr = await request<MergeRequestResponse>('GET', `/merge_requests/${number}`);
  if (sameProject(mr)) return toDetails(mr, slug);
  const fork = await project<{ path_with_namespace?: string }>(
    'GET',
    `/projects/${mr.source_project_id}`,
  ).catch(() => ({ path_with_namespace: undefined }));
  return toDetails(mr, fork.path_with_namespace ?? '');
}

export async function openMergeRequests(
  request: Request,
  slug: string,
): Promise<OpenPullRequest[]> {
  const open = await request<MergeRequestResponse[]>(
    'GET',
    '/merge_requests?state=opened&per_page=100',
  );
  return open.map((mr) => toOpen(mr, slug));
}

/** Merged and closed merge requests, most recently updated first, a hundred of each. */
export async function closedMergeRequests(
  request: Request,
  slug: string,
): Promise<ClosedPullRequest[]> {
  const lists = await Promise.all(
    ['merged', 'closed'].map((state) =>
      request<MergeRequestResponse[]>(
        'GET',
        `/merge_requests?state=${state}&order_by=updated_at&sort=desc&per_page=100`,
      ),
    ),
  );
  return lists
    .flat()
    .map((mr) => closedOf(mr, slug))
    .toSorted((a, b) => b.closedAt.localeCompare(a.closedAt));
}

export async function changedFiles(request: Request, number: number): Promise<string[]> {
  const diffs = await request<{ new_path: string }[]>(
    'GET',
    `/merge_requests/${number}/diffs?per_page=100`,
  );
  return diffs.map((diff) => diff.new_path);
}
