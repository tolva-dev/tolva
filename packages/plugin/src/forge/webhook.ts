import type { CredentialSources } from '../providers.ts';
import type { ChangeTrigger } from './changes.ts';
import type { RepoRef } from './repo.ts';

/** One delivery as the daemon received it: lower-case header names and the raw body. */
export interface WebhookRequest {
  headers: Readonly<Record<string, string | undefined>>;
  body: string;
}

/** The repository a delivery is about and what changed in it. */
export interface WebhookEvent {
  repo: RepoRef;
  triggers: ChangeTrigger[];
}

/**
 * A forge's webhooks as an alternative to polling its change feed: deliveries name the same
 * triggers `changes` would, sooner. The daemon checks every delivery against the secret first.
 */
export interface WebhookIntake {
  /** Whether the delivery is this forge's, from a header only it sends. */
  accepts(request: WebhookRequest): boolean;
  /** The configured secret deliveries must carry; undefined when none is configured. */
  secret(sources: CredentialSources): Promise<string | undefined>;
  /** Whether the delivery carries the secret, compared in constant time. */
  verify(request: WebhookRequest, secret: string): boolean;
  /** What the delivery says changed; undefined for an event tolva does not act on. */
  read(request: WebhookRequest): WebhookEvent | undefined;
}
