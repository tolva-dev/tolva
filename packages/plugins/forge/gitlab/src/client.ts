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
import { withoutTrailingSlashes } from './site.ts';

export type { Fetch, Request } from '@tolva/forge';

/** `baseUrl` is the instance's web address, such as `https://gitlab.com`; the API is under `/api/v4`. */
export type GitLabOptions = ClientOptions<QuotaStore>;

export const gitlabCom = 'https://gitlab.com';

/** Requests under the project's API, as JSON. */
export function client(options: GitLabOptions): Request {
  return instanceClient(options, projectPath(options.repo));
}

/** Requests under the instance's API, such as `/users?username=x`. */
export function instanceClient(options: GitLabOptions, prefix = ''): Request {
  const { token, fetch = globalThis.fetch } = options;
  return async <T>(method: string, path: string, body?: unknown) => {
    const response = await fetch(`${apiBase(options)}${prefix}${path}`, {
      method,
      headers: { ...(await headers(token)), 'content-type': 'application/json' },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    if (!response.ok)
      throw new Error(
        `GitLab ${method} ${path} failed: ${response.status} ${await response.text()}`,
      );
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  };
}

/** Raw bytes under the project's API, following redirects to where GitLab stores them. */
export function downloader(options: GitLabOptions): Download {
  const { token, fetch = globalThis.fetch } = options;
  return async (path) => {
    const url = `${apiBase(options)}${projectPath(options.repo)}${path}`;
    const response = await fetch(url, { method: 'GET', headers: await headers(token) });
    if (!response.ok) throw new Error(`GitLab GET ${path} failed: ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  };
}

export function apiBase({ baseUrl = gitlabCom }: Pick<GitLabOptions, 'baseUrl'>): string {
  return `${withoutTrailingSlashes(baseUrl)}/api/v4`;
}

/** The project's API path: GitLab takes the URL-encoded full path in place of the numeric id. */
export function projectPath(repo: RepoRef): string {
  return `/projects/${encodeURIComponent(slugOf(repo))}`;
}

export async function headers(token: Token): Promise<Record<string, string>> {
  return { authorization: `Bearer ${await tokenOf(token)}`, accept: 'application/json' };
}

/** A repository named by its `group/subgroup/name` slug. */
export function repoOf(slug: string): RepoRef {
  const parts = slug.split('/');
  return { owner: parts.slice(0, -1).join('/'), name: parts.at(-1) ?? '' };
}
