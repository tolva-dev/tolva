import { defaultIntentLimits, intentPolicy, type IntentRules } from '@tolva/core';
import type { Config } from './config.ts';

/**
 * The rules model intents are screened by: the repository's trust per kind, never above the
 * default, and the per-report limits (the shared rate limits of #111 replace these when they land).
 */
export function intentRules(config: Pick<Config, 'repo'>): IntentRules {
  return { policy: intentPolicy(config.repo?.intents), limits: defaultIntentLimits };
}
