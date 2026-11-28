import { slugOf, type RepoRef } from './remote.ts';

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

export interface Forge {
  repo: RepoRef;
  defaultBranch(): Promise<string>;
  findOpenPullRequest(head: string): Promise<PullRequest | undefined>;
  createPullRequest(input: PullRequestInput): Promise<PullRequest>;
}

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export interface GitHubOptions {
  repo: RepoRef;
  token: string;
  fetch?: Fetch;
  baseUrl?: string;
}

export function githubForge({
  repo,
  token,
  fetch = globalThis.fetch,
  baseUrl = 'https://api.github.com',
}: GitHubOptions) {
  const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const response = await fetch(`${baseUrl}/repos/${slugOf(repo)}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    if (!response.ok)
      throw new Error(
        `GitHub ${method} ${path} failed: ${response.status} ${await response.text()}`,
      );
    return (await response.json()) as T;
  };
  const toPullRequest = (pull: { number: number; html_url: string }) => ({
    number: pull.number,
    url: pull.html_url,
  });
  return {
    repo,
    defaultBranch: async () =>
      (await request<{ default_branch: string }>('GET', '')).default_branch,
    findOpenPullRequest: async (head) => {
      const pulls = await request<{ number: number; html_url: string }[]>(
        'GET',
        `/pulls?state=open&head=${repo.owner}:${head}`,
      );
      return pulls[0] && toPullRequest(pulls[0]);
    },
    createPullRequest: async (input) => toPullRequest(await request('POST', '/pulls', input)),
  } satisfies Forge;
}
