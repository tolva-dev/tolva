import type { ForgeQuota, Identity } from '@tolva/forge';
import type { Fetch } from './client.ts';

/** The last quota GitHub reported per credential and resource (`core`, `graphql`, ...). */
export type QuotaStore = Map<string, Map<string, ForgeQuota>>;

/** One store per process, so every forge opened with a credential sees what the others spent. */
export const sharedQuotas: QuotaStore = new Map();

/** A name for the credential that is stable across forges and carries no secret. */
export function credentialKey(identity: Identity | undefined): string {
  if (identity?.kind === 'app') return `github:app:${identity.slug}:${identity.installationId}`;
  return `github:user:${identity?.source ?? 'token'}`;
}

/** The credential's tightest resource: the one with the least of its limit left. */
export function quotaOf(store: QuotaStore, key: string): ForgeQuota | undefined {
  const resources = [...(store.get(key)?.values() ?? [])];
  return resources.toSorted((a, b) => share(a) - share(b))[0];
}

/** Wraps fetch so every answer's `x-ratelimit-*` headers update the store. */
export function observingFetch(
  fetch: Fetch,
  store: QuotaStore,
  key: string,
  now: () => Date,
): Fetch {
  return async (url, init) => {
    const response = await fetch(url, init);
    const quota = fromHeaders(response.headers, key, now());
    if (quota) observe(store, quota.resource, quota.value);
    return response;
  };
}

/** Records a quota for one resource of its credential. */
export function observe(store: QuotaStore, resource: string, quota: ForgeQuota): void {
  const resources = store.get(quota.key) ?? new Map<string, ForgeQuota>();
  store.set(quota.key, resources.set(resource, quota));
}

/** GraphQL's `rateLimit { limit remaining resetAt }`, as the quota of its `graphql` resource. */
export function fromGraphql(
  rate: { limit?: number; remaining?: number; resetAt?: string } | undefined,
  key: string,
  now: Date,
): ForgeQuota | undefined {
  if (rate?.limit === undefined || rate.remaining === undefined || !rate.resetAt) return undefined;
  const { limit, remaining, resetAt } = rate;
  return { key, limit, remaining, resetAt, observedAt: now.toISOString() };
}

function fromHeaders(headers: Headers | undefined, key: string, now: Date) {
  if (typeof headers?.get !== 'function') return undefined;
  const number = (name: string) => Number(headers.get(`x-ratelimit-${name}`) ?? Number.NaN);
  const [limit, remaining, reset] = [number('limit'), number('remaining'), number('reset')];
  if (![limit, remaining, reset].every(Number.isFinite)) return undefined;
  const resetAt = new Date(reset * 1000).toISOString();
  const value = { key, limit, remaining, resetAt, observedAt: now.toISOString() };
  return { resource: headers.get('x-ratelimit-resource') ?? 'core', value };
}

function share(quota: ForgeQuota): number {
  return quota.limit > 0 ? quota.remaining / quota.limit : 1;
}
