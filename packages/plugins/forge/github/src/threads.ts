import { headers, type GitHubOptions } from './client.ts';
import { credentialKey, fromGraphql, observe } from './quota.ts';

const query = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      reviewThreads(first: 100) {
        nodes { isResolved comments(first: 100) { nodes { databaseId } } }
      }
    }
  }
  rateLimit { limit remaining resetAt }
}`;

interface ThreadsResponse {
  data?: {
    rateLimit?: { limit?: number; remaining?: number; resetAt?: string };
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
    headers: await headers(token),
    body: JSON.stringify({ query, variables: { owner: repo.owner, name: repo.name, number } }),
  }).catch(() => undefined);
  if (!response?.ok) return new Set();
  const body = (await response.json().catch(() => ({}))) as ThreadsResponse;
  recordRate(options, body.data?.rateLimit);
  const threads = body.data?.repository?.pullRequest?.reviewThreads?.nodes ?? [];
  return new Set(
    threads
      .filter((thread) => thread.isResolved)
      .flatMap((thread) => thread.comments.nodes.map((comment) => comment.databaseId)),
  );
}

function recordRate(options: GitHubOptions, rate: Parameters<typeof fromGraphql>[0]) {
  const now = options.now?.() ?? new Date();
  const quota = fromGraphql(rate, credentialKey(options.identity), now);
  if (quota && options.quotas) observe(options.quotas, 'graphql', quota);
}
