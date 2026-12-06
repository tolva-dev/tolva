import type { Fetch } from './http.ts';

/** A GET answer kept with its ETag, so the forge can answer the same read again with a 304. */
export interface CachedRead {
  etag: string;
  body: string;
  headers: [string, string][];
}

/** Kept answers by credential, accept header, and URL; oldest use first. */
export type EtagStore = Map<string, CachedRead>;

/** One store per process, so a read a command made answers the same read of a later one. */
export const sharedEtags: EtagStore = new Map();

const maxEntries = 1000;
const maxBodyBytes = 1_000_000;

/**
 * Wraps fetch so a GET it answered before with an ETag is asked with `If-None-Match`, and a 304
 * is served from the kept body as a 200; forges do not count a 304 against the rate limit. A read
 * that sends its own `If-None-Match`, a non-GET, and a non-JSON or large answer pass through.
 */
export function cachingFetch(fetch: Fetch, store: EtagStore, credential: string): Fetch {
  return async (url, init) => {
    const headers = new Headers(init.headers);
    if ((init.method ?? 'GET') !== 'GET' || headers.has('if-none-match')) return fetch(url, init);
    const key = `${credential} ${headers.get('accept') ?? ''} ${url}`;
    const cached = store.get(key);
    const asked = cached ? withEtag(init, cached.etag) : init;
    const response = await fetch(url, asked);
    if (cached && response.status === 304) return served(store, key, cached);
    return kept(store, key, response);
  };
}

function withEtag(init: RequestInit, etag: string): RequestInit {
  const headers = Object.fromEntries(new Headers(init.headers));
  return { ...init, headers: { ...headers, 'if-none-match': etag } };
}

function served(store: EtagStore, key: string, cached: CachedRead): Response {
  store.delete(key);
  store.set(key, cached);
  return new Response(cached.body, { status: 200, headers: cached.headers });
}

async function kept(store: EtagStore, key: string, response: Response): Promise<Response> {
  const etag = response.headers?.get?.('etag');
  if (!response.ok || !etag || !isJson(response)) return response;
  const body = await response.text();
  const headers = [...response.headers];
  if (body.length <= maxBodyBytes) remember(store, key, { etag, body, headers });
  return new Response(body, { status: response.status, headers });
}

function remember(store: EtagStore, key: string, read: CachedRead): void {
  store.delete(key);
  store.set(key, read);
  [...store.keys()].slice(0, Math.max(0, store.size - maxEntries)).forEach((old) => {
    store.delete(old);
  });
}

function isJson(response: Response): boolean {
  return (response.headers.get('content-type') ?? '').includes('json');
}
