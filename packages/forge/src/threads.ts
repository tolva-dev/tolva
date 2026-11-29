import type { GitHubOptions } from './client.ts';

const query = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      reviewThreads(first: 100) {
        nodes { isResolved comments(first: 100) { nodes { databaseId } } }
      }
    }
  }
}`;

interface ThreadsResponse {
  data?: {
    repository?: {
      pullRequest?: {
        reviewThreads?: {
          nodes?: { isResolved: boolean; comments: { nodes: { databaseId: number }[] } }[];
        };
      };
    };
  };
}

/** Ids of review comments in resolved threads; empty when GitHub's GraphQL API cannot answer. */
export async function resolvedCommentIds(
  options: GitHubOptions,
  number: number,
): Promise<Set<number>> {
  const { fetch = globalThis.fetch, baseUrl = 'https://api.github.com', repo, token } = options;
  const response = await fetch(`${baseUrl}/graphql`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    body: JSON.stringify({ query, variables: { owner: repo.owner, name: repo.name, number } }),
  }).catch(() => undefined);
  if (!response?.ok) return new Set();
  const body = (await response.json().catch(() => ({}))) as ThreadsResponse;
  const threads = body.data?.repository?.pullRequest?.reviewThreads?.nodes ?? [];
  return new Set(
    threads
      .filter((thread) => thread.isResolved)
      .flatMap((thread) => thread.comments.nodes.map((comment) => comment.databaseId)),
  );
}
