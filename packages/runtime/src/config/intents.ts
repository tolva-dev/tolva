import { defaultIntentLimits, intentPolicy, writeLimitsOf, type IntentRules } from '@tolva/core';
import type { Config } from './config.ts';

/**
 * The rules model intents are screened by: the repository's trust per kind, never above the
 * default, and the per-report caps. A report's comments all share one subject, head, and source,
 * so their cap is also the shared `comment` write limit (`writes.limits`); the other kinds are
 * only recorded, so their caps stay per report.
 */
export function intentRules(config: Pick<Config, 'repo' | 'owner'>): IntentRules {
  const shared = writeLimitsOf(config.owner?.writes?.limits, config.repo?.writes?.limits);
  const comment = Math.min(defaultIntentLimits.comment, shared.comment);
  return {
    policy: intentPolicy(config.repo?.intents),
    limits: { ...defaultIntentLimits, comment },
  };
}
