import type { UpstreamTools } from '@tolva/core';

export type Fetcher = UpstreamTools['fetch'];

const timeoutMs = 30_000;
const maxBytes = 64 * 1024 * 1024;
const userAgent = 'tolva (+https://github.com/tolva-dev/tolva)';

/** The fetch readers look upstream with: https only, a timeout, and a size limit. */
export function httpFetcher(request: typeof fetch = fetch): Fetcher {
  return async (url, headers = {}) => {
    if (!url.startsWith('https://')) throw new Error(`refusing to fetch ${url}: not https`);
    const response = await request(url, {
      headers: { 'user-agent': userAgent, ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`GET ${url}: ${response.status}`);
    if (Number(response.headers.get('content-length') ?? 0) > maxBytes) throw tooLarge(url);
    const body = new Uint8Array(await response.arrayBuffer());
    if (body.length > maxBytes) throw tooLarge(url);
    return body;
  };
}

export const defaultFetcher: Fetcher = httpFetcher();

function tooLarge(url: string): Error {
  return new Error(`GET ${url}: larger than ${maxBytes / 1024 / 1024} MiB`);
}
