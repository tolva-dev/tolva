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

export function client({
  repo,
  token,
  fetch = globalThis.fetch,
  baseUrl = 'https://api.github.com',
}: GitHubOptions): Request {
  return async <T>(method: string, path: string, body?: unknown) => {
    const response = await fetch(`${baseUrl}/repos/${slugOf(repo)}${path}`, {
      method,
      headers: await headers(token),
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      throw new Error(
        `GitHub ${method} ${path} failed: ${response.status} ${await response.text()}`,
      );
    }
    return (await response.json()) as T;
  };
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
