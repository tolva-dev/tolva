import type { Request } from './client.ts';

export interface IssueComment {
  author: string;
  body: string;
  createdAt: string;
}

export async function issueComments(request: Request, number: number): Promise<IssueComment[]> {
  const comments = await request<
    { user: { login: string } | null; body: string | null; created_at: string }[]
  >('GET', `/issues/${number}/comments?per_page=100`);
  return comments.map((comment) => ({
    author: comment.user?.login ?? '',
    body: comment.body ?? '',
    createdAt: comment.created_at,
  }));
}

/** Whether the person may push to the repository; false when GitHub cannot say. */
export async function canWrite(request: Request, login: string): Promise<boolean> {
  const answer = await request<{ permission?: string }>(
    'GET',
    `/collaborators/${encodeURIComponent(login)}/permission`,
  ).catch(() => ({ permission: undefined }));
  return writePermissions.has(answer.permission ?? '');
}

/** The commit's committer date: the earliest time it could have been pushed as the head. */
export async function commitDate(request: Request, sha: string): Promise<string | undefined> {
  const commit = await request<{ commit?: { committer?: { date?: string } } }>(
    'GET',
    `/commits/${sha}`,
  ).catch(() => ({ commit: undefined }));
  return commit.commit?.committer?.date;
}

const writePermissions = new Set(['admin', 'maintain', 'write']);
