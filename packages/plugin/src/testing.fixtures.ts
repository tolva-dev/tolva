import type { UpstreamTools } from './dependency-updates.ts';

/** Test helpers for plugin packages, exported as `@tolva/plugin/testing`. */
export { tarGzOf, tarOf, zipOf } from './archive.fixtures.ts';

/** Upstream tools whose fetch answers recorded responses by URL and rejects anything else. */
export function recordedTools(
  responses: Record<string, unknown>,
): UpstreamTools & { urls: string[] } {
  const urls: string[] = [];
  const fetch = async (url: string) => {
    urls.push(url);
    if (!(url in responses)) throw new Error(`GET ${url}: 404`);
    const body = responses[url];
    return body instanceof Uint8Array ? body : new TextEncoder().encode(JSON.stringify(body));
  };
  const offline = () => Promise.reject(new Error('not recorded'));
  return { fetch, run: offline, compare: offline, urls };
}
