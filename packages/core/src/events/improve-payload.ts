import { z } from 'zod';

/**
 * An Improve candidate its fix agent stopped on without a pull request: the rule, the fingerprints
 * it was given, whether it `declined` (the findings are wrong) or was `blocked`, the agent's
 * reason, and the fingerprints it asked to suppress. Improve cools these fingerprints down like a
 * pull request closed unmerged; Learn proposes ignoring a declined candidate's fingerprints.
 */
export const improveDeclinedPayload = z.object({
  rule: z.string(),
  fingerprints: z.array(z.string()),
  outcome: z.enum(['declined', 'blocked']),
  reason: z.string(),
  suppress: z.array(z.object({ fingerprint: z.string(), reason: z.string() })).optional(),
});
