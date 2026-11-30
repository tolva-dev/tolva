import { slugOf } from '@tolva/forge';
import { headers, type GitHubOptions } from './client.ts';

/** A conditional read: unchanged since the ETag (a 304, free of the rate limit), or the new body. */
export type Read<T> = { changed: false } | { changed: true; etag: string | undefined; body: T };

export type Conditional = <T>(path: string, etag: string | undefined) => Promise<Read<T>>;

/** GETs under the repository with `If-None-Match`, so a read of something unchanged costs nothing. */
export function conditional({
  repo,
  token,
  fetch = globalThis.fetch,
  baseUrl = 'https://api.github.com',
}: GitHubOptions): Conditional {
  return async <T>(path: string, etag: string | undefined): Promise<Read<T>> => {
    const response = await fetch(`${baseUrl}/repos/${slugOf(repo)}${path}`, {
      method: 'GET',
      headers: { ...(await headers(token)), ...(etag && { 'if-none-match': etag }) },
    });
    if (response.status === 304) return { changed: false };
    if (!response.ok) throw new Error(`GitHub GET ${path} failed: ${response.status}`);
    const body = (await response.json()) as T;
    return { changed: true, etag: response.headers.get('etag') ?? undefined, body };
  };
}
