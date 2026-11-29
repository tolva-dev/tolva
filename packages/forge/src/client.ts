import { slugOf, type RepoRef } from './remote.ts';

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export interface GitHubOptions {
  repo: RepoRef;
  token: string;
  fetch?: Fetch;
  baseUrl?: string;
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
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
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
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
      redirect: 'follow',
    });
    if (!response.ok) throw new Error(`GitHub GET ${path} failed: ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  };
}
