import {
  slugOf,
  tokenOf,
  type ClientOptions,
  type Download,
  type Request,
  type Token,
} from '@tolva/forge';
import type { QuotaStore } from './quota.ts';

export { tokenOf, type Download, type Fetch, type Request, type Token } from '@tolva/forge';

export interface GitHubOptions extends ClientOptions<QuotaStore> {
  /** Whether the identity may post check runs; only an app granted them can. */
  checkRuns?: boolean;
}

/**
 * Requests under the repository. A GET for a full page (`per_page=100`) of a list follows the
 * `Link: rel="next"` pages on the same API, up to `maxPages`, and answers them as one list.
 */
export function client({
  repo,
  token,
  fetch = globalThis.fetch,
  baseUrl = 'https://api.github.com',
}: GitHubOptions): Request {
  const root = `${baseUrl}/repos/${slugOf(repo)}`;
  const send = async (method: string, url: string, body?: unknown) => {
    const response = await fetch(url, {
      method,
      headers: await headers(token),
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      const path = url.startsWith(root) ? url.slice(root.length) : url;
      throw new Error(
        `GitHub ${method} ${path} failed: ${response.status} ${await response.text()}`,
      );
    }
    const next = nextPage(response);
    return {
      body: (await response.json()) as unknown,
      next: next?.startsWith(`${baseUrl}/`) ? next : undefined,
    };
  };
  return async <T>(method: string, path: string, body?: unknown) => {
    const first = await send(method, `${root}${path}`, body);
    if (method !== 'GET' || !path.includes('per_page=100')) return first.body as T;
    return (await restOf(first, (url) => send('GET', url))) as T;
  };
}

const maxPages = 10;

type Page = { body: unknown; next: string | undefined };

async function restOf(page: Page, get: (url: string) => Promise<Page>, read = 1): Promise<unknown> {
  if (!Array.isArray(page.body) || !page.next || read >= maxPages) return page.body;
  const rest = await restOf(await get(page.next), get, read + 1);
  return [...page.body, ...(Array.isArray(rest) ? rest : [])];
}

/** The `rel="next"` URL of a `Link` header, when the list has more pages. */
export function nextPage(response: Response): string | undefined {
  const link = response.headers?.get?.('link') ?? '';
  return /<([^>]+)>;\s*rel="next"/.exec(link)?.[1];
}

export function downloader({
  repo,
  token,
  fetch = globalThis.fetch,
  baseUrl = 'https://api.github.com',
}: GitHubOptions): Download {
  return async (path) => {
    const response = await fetch(`${baseUrl}/repos/${slugOf(repo)}${path}`, {
      method: 'GET',
      headers: await headers(token),
      redirect: 'follow',
    });
    if (!response.ok) throw new Error(`GitHub GET ${path} failed: ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  };
}

export async function headers(token: Token): Promise<Record<string, string>> {
  return { authorization: `Bearer ${await tokenOf(token)}`, accept: 'application/vnd.github+json' };
}
