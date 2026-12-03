import { slugOf, type Identity, type RepoRef } from '@tolva/forge';
import type { QuotaStore } from './quota.ts';

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;
export type Token = string | (() => Promise<string>);

export interface GitHubOptions {
  repo: RepoRef;
  /** A fixed token, or a function returning a fresh one for each request. */
  token: Token;
  identity?: Identity;
  /** Whether the identity may post check runs; only an app granted them can. */
  checkRuns?: boolean;
  fetch?: Fetch;
  baseUrl?: string;
  /** Where the rate limits GitHub reports are kept; the process-wide store when omitted. */
  quotas?: QuotaStore;
  now?: () => Date;
}

export type Request = <T>(method: string, path: string, body?: unknown) => Promise<T>;
export type Download = (path: string) => Promise<Uint8Array>;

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

/** The token now: the fixed one, or a fresh one from the function. */
export async function tokenOf(token: Token): Promise<string> {
  return typeof token === 'string' ? token : token();
}
