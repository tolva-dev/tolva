import {
  slugOf,
  tokenOf,
  type ClientOptions,
  type Download,
  type RepoRef,
  type Request,
  type Token,
} from '@tolva/forge';
import type { QuotaStore } from './quota.ts';

export type { Fetch, Request } from '@tolva/forge';

/** `username` makes the token an API token or app password, sent as Basic auth; else a Bearer token. */
export interface BitbucketOptions extends ClientOptions<QuotaStore> {
  username?: string;
}

export const apiBase = 'https://api.bitbucket.org/2.0';

/** Requests under the repository's API, as JSON. */
export function client(options: BitbucketOptions): Request {
  return apiClient(options, repositoryPath(options.repo));
}

/** Requests under the API root, such as `/workspaces/x/permissions`; a full API URL is kept as is. */
export function apiClient(options: BitbucketOptions, prefix = ''): Request {
  const { fetch = globalThis.fetch } = options;
  return async <T>(method: string, path: string, body?: unknown) => {
    const sent = { ...(await headers(options)), 'content-type': 'application/json' };
    const json = body === undefined ? {} : { body: JSON.stringify(body) };
    const response = await fetch(urlOf(prefix, path), { method, headers: sent, ...json });
    return parsed<T>(response, `${method} ${path}`);
  };
}

/** The answer's JSON, or an error with its status and body; never the request's headers. */
async function parsed<T>(response: Response, request: string): Promise<T> {
  const text = await response.text();
  if (!response.ok) throw new Error(`Bitbucket ${request} failed: ${response.status} ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Raw bytes under the repository's API, following redirects to where Bitbucket stores them. */
export function downloader(
  options: BitbucketOptions,
  prefix = repositoryPath(options.repo),
): Download {
  const { fetch = globalThis.fetch } = options;
  return async (path) => {
    const response = await fetch(urlOf(prefix, path), {
      method: 'GET',
      headers: await headers(options),
    });
    if (!response.ok) throw new Error(`Bitbucket GET ${path} failed: ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  };
}

/** The repository's API path. */
export function repositoryPath(repo: RepoRef | string): string {
  return `/repositories/${typeof repo === 'string' ? repo : slugOf(repo)}`;
}

export async function headers(options: {
  token: Token;
  username?: string;
}): Promise<Record<string, string>> {
  const token = await tokenOf(options.token);
  const authorization = options.username
    ? `Basic ${Buffer.from(`${options.username}:${token}`).toString('base64')}`
    : `Bearer ${token}`;
  return { authorization, accept: 'application/json' };
}

/** Only a URL under the API is followed as given, so the token never leaves for another host. */
function urlOf(prefix: string, path: string): string {
  return path.startsWith(`${apiBase}/`) ? path : `${apiBase}${prefix}${path}`;
}
