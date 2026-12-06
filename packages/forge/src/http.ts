import type { Identity, RepoRef } from '@tolva/plugin';
import type { EtagStore } from './etags.ts';

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** A fixed token, or a function returning a fresh one for each request. */
export type Token = string | (() => Promise<string>);

/** The token now: the fixed one, or a fresh one from the function. */
export async function tokenOf(token: Token): Promise<string> {
  return typeof token === 'string' ? token : token();
}

/** Wraps fetch so the headers of every answer reach `observe`, such as the rate limit they report. */
export function observingFetch(fetch: Fetch, observe: (headers: Headers) => void): Fetch {
  return async (url, init) => {
    const response = await fetch(url, init);
    if (typeof response.headers?.get === 'function') observe(response.headers);
    return response;
  };
}

/** A conditional read: unchanged since the ETag (a 304), or the new body and its ETag. */
export type Read<T> = { changed: false } | { changed: true; etag: string | undefined; body: T };

export type Conditional = <T>(path: string, etag: string | undefined) => Promise<Read<T>>;

export interface ConditionalOptions {
  fetch: Fetch;
  /** The forge's name, for errors. */
  forge: string;
  url(path: string): string;
  headers(): Promise<Record<string, string>>;
}

/** GETs with `If-None-Match`, so the forge answers a read of something unchanged with no body. */
export function conditionalReads({ fetch, forge, url, headers }: ConditionalOptions): Conditional {
  return async <T>(path: string, etag: string | undefined): Promise<Read<T>> => {
    const response = await fetch(url(path), {
      method: 'GET',
      headers: { ...(await headers()), ...(etag && { 'if-none-match': etag }) },
    });
    if (response.status === 304) return { changed: false };
    if (!response.ok) throw new Error(`${forge} GET ${path} failed: ${response.status}`);
    const body = (await response.json()) as T;
    return { changed: true, etag: response.headers.get('etag') ?? undefined, body };
  };
}

/** What a forge's REST client is opened with; `Quotas` is where it keeps the rate limits it reads. */
export interface ClientOptions<Quotas> {
  repo: RepoRef;
  token: Token;
  identity?: Identity;
  fetch?: Fetch;
  /** Where the API lives; the forge's public service when omitted. */
  baseUrl?: string;
  /** Where the rate limits the forge reports are kept; the process-wide store when omitted. */
  quotas?: Quotas;
  /** Where GET answers are kept for conditional reads; the process-wide store when omitted. */
  etags?: EtagStore;
  now?: () => Date;
}

export type Request = <T>(method: string, path: string, body?: unknown) => Promise<T>;
export type Download = (path: string) => Promise<Uint8Array>;
