import { observingFetch, type ForgeQuota } from '@tolva/forge';
import type { BitbucketOptions } from './client.ts';

/** The last quota Bitbucket reported, per credential. */
export type QuotaStore = Map<string, ForgeQuota>;

/** One store per process, so every forge opened with a credential sees what the others spent. */
const sharedQuotas: QuotaStore = new Map();

/** Bitbucket's limits are per rolling hour. */
const window = 3_600_000;

/**
 * The options with a fetch that keeps the quota every answer reports, under a name for the
 * credential that is stable across forges and carries no secret, and the reader of that quota.
 */
export function quotaKept(options: BitbucketOptions) {
  const { identity, quotas = sharedQuotas, now = () => new Date() } = options;
  const key = `bitbucket:${identity?.kind === 'user' ? identity.source : 'token'}`;
  const keep = (headers: Headers) => {
    const reported = fromHeaders(headers, key, now());
    if (reported) quotas.set(key, reported);
  };
  const fetch = observingFetch(options.fetch ?? globalThis.fetch, keep);
  return { options: { ...options, fetch }, quota: () => quotas.get(key) };
}

/**
 * `X-RateLimit-Limit` with `X-RateLimit-Remaining` and `X-RateLimit-Reset` where Bitbucket sends
 * them; where it sends only `X-RateLimit-NearLimit`, a fifth of the limit is left once it is true.
 */
export function fromHeaders(headers: Headers, key: string, now: Date): ForgeQuota | undefined {
  const number = (name: string) => Number(headers.get(`x-ratelimit-${name}`) ?? Number.NaN);
  const limit = number('limit');
  if (!Number.isFinite(limit)) return undefined;
  const remaining = remainingOf(number('remaining'), headers.get('x-ratelimit-nearlimit'), limit);
  if (remaining === undefined) return undefined;
  const reset = number('reset');
  const resetAt = Number.isFinite(reset) ? reset * 1000 : now.getTime() + window;
  const observedAt = now.toISOString();
  return { key, limit, remaining, resetAt: new Date(resetAt).toISOString(), observedAt };
}

function remainingOf(reported: number, near: string | null, limit: number): number | undefined {
  if (Number.isFinite(reported)) return reported;
  if (near === 'true') return Math.floor(limit / 5);
  return near === 'false' ? limit : undefined;
}
