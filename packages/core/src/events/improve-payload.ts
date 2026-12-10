import { z } from 'zod';

/**
 * An Improve candidate that came to nothing: the rule, the fingerprints it was given, and whether
 * its fix agent `declined` (the findings are wrong) or was `blocked` without a pull request, or
 * Land closed its pull request because `tolva/verify` `rejected` it (`pull`), with the reason and
 * the fingerprints the agent asked to suppress. Improve cools these fingerprints down like a pull
 * request closed unmerged; Learn proposes ignoring a declined candidate's fingerprints and says why
 * a rejected one was closed.
 */
export const improveDeclinedPayload = z.object({
  rule: z.string(),
  fingerprints: z.array(z.string()),
  outcome: z.enum(['declined', 'blocked', 'rejected']),
  reason: z.string(),
  pull: z.int().positive().optional(),
  suppress: z.array(z.object({ fingerprint: z.string(), reason: z.string() })).optional(),
});
