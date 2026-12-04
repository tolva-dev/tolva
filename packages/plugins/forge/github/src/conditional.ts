import { conditionalReads, slugOf, type Conditional } from '@tolva/forge';
import { headers, type GitHubOptions } from './client.ts';

export type { Conditional } from '@tolva/forge';

/** GETs under the repository with `If-None-Match`, so a read of something unchanged costs nothing. */
export function conditional({
  repo,
  token,
  fetch = globalThis.fetch,
  baseUrl = 'https://api.github.com',
}: GitHubOptions): Conditional {
  return conditionalReads({
    fetch,
    forge: 'GitHub',
    url: (path) => `${baseUrl}/repos/${slugOf(repo)}${path}`,
    headers: () => headers(token),
  });
}
