import type {
  ClosedPullRequest,
  OpenPullRequest,
  PullRequest,
  PullRequestDetails,
  PullRequestInput,
} from '@tolva/forge';
import type { Request } from './client.ts';
import type { Commits } from './commits.ts';
import { literal, paged, query } from './pages.ts';
import {
  closedOf,
  mergeabilityOf,
  toDetails,
  toOpen,
  type PullRequestResponse,
} from './pull-requests.ts';

interface DiffStat {
  status: string;
  new: { path: string } | null;
  old: { path: string } | null;
}

const toPullRequest = (pr: PullRequestResponse): PullRequest => ({
  number: pr.id,
  url: pr.links.html.href,
});

export async function findOpen(request: Request, head: string): Promise<PullRequest | undefined> {
  const q = query(`state="OPEN" AND source.branch.name=${literal(head)}`);
  const [open] = await paged<PullRequestResponse>(request, `/pullrequests?${q}&pagelen=1`, 1);
  return open && toPullRequest(open);
}

export async function createPullRequest(
  request: Request,
  { head, base, title, body }: PullRequestInput,
): Promise<PullRequest> {
  const pr = await request<PullRequestResponse>('POST', '/pullrequests', {
    title,
    description: body,
    source: { branch: { name: head } },
    destination: { branch: { name: base } },
  });
  return toPullRequest(pr);
}

/** The pull request with full hashes, and a conflict when its diffstat shows one. */
export async function details(
  request: Request,
  commits: Commits,
  number: number,
): Promise<PullRequestDetails> {
  const pr = await request<PullRequestResponse>('GET', `/pullrequests/${number}`);
  const [head, base, stats] = await Promise.all([
    commits(pr.source.commit?.hash ?? ''),
    commits(pr.destination.commit?.hash ?? ''),
    pr.state === 'OPEN' ? diffStats(request, number) : [],
  ]);
  const mergeability = mergeabilityOf(
    pr.state,
    stats.map((stat) => stat.status),
  );
  return toDetails(pr, { head, base }, mergeability);
}

export async function openPulls(
  request: Request,
  commits: Commits,
  slug: string,
): Promise<OpenPullRequest[]> {
  const open = await paged<PullRequestResponse>(request, '/pullrequests?state=OPEN&pagelen=50');
  return Promise.all(
    open.map(async (pr) => toOpen(pr, await commits(pr.source.commit?.hash ?? ''), slug)),
  );
}

/** Merged and declined pull requests, most recently updated first, a hundred of them. */
export async function closedPulls(
  request: Request,
  commits: Commits,
  slug: string,
): Promise<ClosedPullRequest[]> {
  const path = '/pullrequests?state=MERGED&state=DECLINED&sort=-updated_on&pagelen=50';
  const closed = await paged<PullRequestResponse>(request, path);
  return Promise.all(
    closed.map(async (pr) => {
      const merge = pr.merge_commit?.hash;
      return closedOf(pr, slug, merge ? await commits(merge) : undefined);
    }),
  );
}

export async function changedFiles(request: Request, number: number): Promise<string[]> {
  const stats = await diffStats(request, number);
  return stats.flatMap((stat) => [stat.new?.path ?? stat.old?.path ?? ''].filter(Boolean));
}

async function diffStats(request: Request, number: number): Promise<DiffStat[]> {
  return paged<DiffStat>(request, `/pullrequests/${number}/diffstat?pagelen=100`, 500);
}
