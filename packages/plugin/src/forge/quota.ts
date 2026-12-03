/**
 * How much of the forge's API rate limit a credential has left, normalized at the plugin boundary.
 * Forges that share a credential share one quota, named by `key`.
 */
export interface ForgeQuota {
  /** An opaque name of the credential the quota belongs to; never the credential itself. */
  key: string;
  limit: number;
  remaining: number;
  /** When the window resets and `remaining` is back to `limit`, as an ISO time. */
  resetAt: string;
  /** When the forge last reported it, as an ISO time. */
  observedAt: string;
}
