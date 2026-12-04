import type { MergeResult } from '@tolva/forge';
import type { Request } from './client.ts';
import type { Commits } from './commits.ts';
import type { PullRequestResponse } from './pull-requests.ts';

/**
 * Merges when the head is still `sha`. Bitbucket's merge takes no expected head, so the head is
 * checked just before the merge call; a push in between those two calls is merged too.
 */
export async function mergePull(
  request: Request,
  commits: Commits,
  number: number,
  sha: string,
  title: string,
): Promise<MergeResult> {
  try {
    const head = await headOf(request, commits, number);
    if (head !== sha) return { merged: false, message: moved(number, head, sha) };
    const merged = await request<Partial<PullRequestResponse>>(
      'POST',
      `/pullrequests/${number}/merge`,
      {
        type: 'pullrequest',
        message: title,
      },
    );
    if (merged.state !== 'MERGED')
      return {
        merged: false,
        message: `pull request #${number} is ${merged.state ?? 'still merging'}`,
      };
    const commit = await commits(merged.merge_commit?.hash ?? '');
    return { merged: true, sha: commit, message: 'merged' };
  } catch (error) {
    return { merged: false, message: error instanceof Error ? error.message : String(error) };
  }
}

/** Bitbucket has no API that updates a pull request's branch from its destination. */
export async function updateBranch(
  request: Request,
  commits: Commits,
  number: number,
  expectedHead: string,
): Promise<void> {
  const head = await headOf(request, commits, number);
  if (head !== expectedHead) throw new Error(moved(number, head, expectedHead));
  throw new Error(`Bitbucket cannot update pull request #${number}'s branch through its API`);
}

async function headOf(request: Request, commits: Commits, number: number): Promise<string> {
  const pr = await request<PullRequestResponse>('GET', `/pullrequests/${number}`);
  return commits(pr.source.commit?.hash ?? '');
}

function moved(number: number, head: string, expected: string): string {
  return `pull request #${number} is at ${head}, not the expected ${expected}`;
}
