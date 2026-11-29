import type { Request } from './client.ts';

export interface MergeResult {
  merged: boolean;
  sha?: string;
  message: string;
}

export async function updateBranch(
  request: Request,
  number: number,
  expectedHead: string,
): Promise<void> {
  await request('PUT', `/pulls/${number}/update-branch`, { expected_head_sha: expectedHead });
}

export async function mergePull(
  request: Request,
  number: number,
  sha: string,
  title: string,
): Promise<MergeResult> {
  try {
    const result = await request<{ merged: boolean; sha: string; message: string }>(
      'PUT',
      `/pulls/${number}/merge`,
      {
        sha,
        merge_method: 'merge',
        commit_title: title,
      },
    );
    return { merged: result.merged, sha: result.sha, message: result.message };
  } catch (error) {
    return { merged: false, message: error instanceof Error ? error.message : String(error) };
  }
}

export async function addLabels(request: Request, number: number, labels: string[]): Promise<void> {
  await request('POST', `/issues/${number}/labels`, { labels });
}
