import { z } from 'zod';

const effect = z.enum(['reject', 'block', 'decide', 'inform']);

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
  kind: z.literal('size').optional(),
  /** The head at the base's density, the excess scored, and the absolute score, when relative. */
  relative: z.object({ expected: z.number(), excess: z.number(), absolute: z.number() }).optional(),
  /** The parts, such as functions, that changed most. */
  parts: z
    .array(
      z.object({
        key: z.string(),
        base: z.number().nullable(),
        head: z.number().nullable(),
        delta: z.number(),
      }),
    )
    .optional(),
});

/** One offsetting rule of the base branch's policy, and whether the change met it. */
const offset = z.object({
  rule: z.int().positive(),
  finding: z.array(z.string()),
  effect: z.enum(['decide', 'inform']).optional(),
  applied: z.boolean(),
  reason: z.string(),
});

/** One indicator a work type's requirement names; `met` is null when it could not be told. */
const requirement = z.object({
  requirement: z.int().positive(),
  workType: z.string(),
  check: z.enum(['not-worse', 'improves']),
  indicator: z.string(),
  met: z.boolean().nullable(),
  reason: z.string(),
});

/** What a bounded `judge-tradeoff` call said of a neutral trade-off; evidence, never a number. */
const intent = z.object({
  justified: z.enum(['yes', 'no', 'unclear']),
  reason: z.string(),
  agent: z.string(),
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
  /** Whether size-like indicators were scored against the change's growth, and why. */
  sizing: z
    .object({
      relative: z.boolean(),
      reason: z.string(),
      growth: z.number().optional(),
      absoluteNet: z.number().optional(),
      explained: z.object({ lines: z.number(), of: z.number(), gains: z.number() }).optional(),
    })
    .optional(),
  /** Entry points, behavior tests, and claims added and removed, per kind that moved. */
  gains: z
    .array(
      z.object({
        kind: z.enum(['command', 'flag', 'route', 'test', 'claim']),
        added: z.int().nonnegative(),
        removed: z.int().nonnegative(),
      }),
    )
    .optional(),
  change: z.array(
    z.object({
      id: z.string(),
      unit: z.string(),
      value: z.number().nullable(),
      limit: z.number().nullable(),
    }),
  ),
  offsets: z.array(offset),
  requirements: z.array(requirement).optional(),
  lowered: z.array(
    z.object({ fingerprint: z.string(), kind: z.string(), effect, because: z.string() }),
  ),
  /** Fingerprints of the findings a `tradeoff` decision asks about; none when it was not asked. */
  decision: z.array(z.string()).optional(),
  intent: intent.optional(),
});
