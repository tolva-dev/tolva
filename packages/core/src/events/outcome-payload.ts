import { z } from 'zod';
import { origins } from '../flow/change.ts';

export const pullOutcomes = ['merged', 'closed', 'reverted'] as const;

export type PullOutcome = (typeof pullOutcomes)[number];

/** How a pull request ended, as seen on the forge: once per pull request and outcome. */
export const pullOutcomePayload = z.object({
  outcome: z.enum(pullOutcomes),
  origin: z.enum(origins),
  /** The rule an Improve pull request fixed, from its marker. */
  rule: z.string().optional(),
  /** When it happened on the forge or the default branch, not when it was seen. */
  at: z.string(),
  /** The merge commit; for `reverted`, the merge commit that was reverted. */
  commit: z.string().optional(),
  /** What reverted it: a default-branch commit, or the pull request that reverted it. */
  by: z.object({ commit: z.string().optional(), pull: z.int().positive().optional() }).optional(),
});
