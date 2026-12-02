import { z } from 'zod';

const effect = z.enum(['block', 'decide', 'inform']);

/** One indicator base → head: its scale, the base branch's weight, and its share of the net. */
const delta = z.object({
  id: z.string(),
  aspect: z.string(),
  unit: z.string(),
  base: z.number().nullable(),
  head: z.number(),
  delta: z.number().nullable(),
  scale: z.number(),
  weight: z.enum(['critical', 'high', 'normal', 'low']),
  score: z.number().nullable(),
  informational: z.literal(true).optional(),
});

/** One offsetting rule of the base branch's policy, and whether the change met it. */
const offset = z.object({
  rule: z.int().positive(),
  finding: z.array(z.string()),
  effect: z.enum(['decide', 'inform']).optional(),
  applied: z.boolean(),
  reason: z.string(),
});

/**
 * The trade-off of a pull request head: every delta, the net score and its class, the values of
 * the change, the offsetting rules, the findings they lowered, and the findings left to the owner.
 */
export const tradeoffResultPayload = z.object({
  status: z.string(),
  net: z.number(),
  class: z.enum(['improved', 'neutral', 'worse']),
  band: z.number(),
  deltas: z.array(delta),
  change: z.array(
    z.object({
      id: z.string(),
      unit: z.string(),
      value: z.number().nullable(),
      limit: z.number().nullable(),
    }),
  ),
  offsets: z.array(offset),
  lowered: z.array(
    z.object({ fingerprint: z.string(), kind: z.string(), effect, because: z.string() }),
  ),
  /** Fingerprints of the findings a `tradeoff` decision asks about; none when it was not asked. */
  decision: z.array(z.string()).optional(),
});
