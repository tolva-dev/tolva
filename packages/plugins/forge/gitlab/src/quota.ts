import {
  observingFetch as observing,
  type Fetch,
  type ForgeQuota,
  type Identity,
} from '@tolva/forge';

/** The last quota GitLab reported, per credential. */
export type QuotaStore = Map<string, ForgeQuota>;

/** One store per process, so every forge opened with a credential sees what the others spent. */
export const sharedQuotas: QuotaStore = new Map();

/** A name for the credential that is stable across forges and carries no secret. */
export function credentialKey(baseUrl: string, identity: Identity | undefined): string {
  const host = new URL(baseUrl).host;
  const source = identity?.kind === 'user' ? identity.source : 'token';
  return `gitlab:${host}:${source}`;
}

/** A fetch that keeps the quota every answer's `RateLimit-*` headers report for the credential. */
export function quotaFetch(fetch: Fetch, store: QuotaStore, key: string, now: () => Date): Fetch {
  return observing(fetch, (headers) => {
    const quota = fromHeaders(headers, key, now());
    if (quota) store.set(key, quota);
  });
}

/** `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset` (epoch seconds), as a quota. */
function fromHeaders(headers: Headers, key: string, now: Date): ForgeQuota | undefined {
  const number = (name: string) => Number(headers.get(`ratelimit-${name}`) ?? Number.NaN);
  const [limit, remaining, reset] = [number('limit'), number('remaining'), number('reset')];
  if (![limit, remaining, reset].every(Number.isFinite)) return undefined;
  const resetAt = new Date(reset * 1000).toISOString();
  return { key, limit, remaining, resetAt, observedAt: now.toISOString() };
}
