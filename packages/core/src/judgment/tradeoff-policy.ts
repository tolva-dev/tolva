import { z } from 'zod';
import type { Weight } from '../model/indicator.ts';
import { normalizeSchema } from './tradeoff-normalize-policy.ts';
import { requirementSchema } from './tradeoff-requirement-policy.ts';

const oneOrMany = z.union([z.string(), z.array(z.string())]);

const offsetRule = z.strictObject({
  finding: oneOrMany.describe(
    'The finding kinds the rule may lower, such as `transition/over-budget`.',
  ),
  when: z
    .strictObject({
      improved: oneOrMany
        .optional()
        .describe('Indicator ids; at least one must improve by `min` of its scale.'),
      min: z
        .number()
        .positive()
        .optional()
        .describe('How many of its scales a listed indicator must improve by; 1 by default.'),
      net: z
        .enum(['improved', 'neutral'])
        .optional()
        .describe('The least net class the rule needs; `neutral` (not worse) by default.'),
    })
    .optional()
    .describe('What the change must meet; every condition given must hold.'),
  workType: oneOrMany.optional().describe('The work types the rule is limited to.'),
  effect: z
    .enum(['decide', 'inform'])
    .optional()
    .describe('The effect the finding is lowered to; one step lower by default.'),
});

export const tradeoffPolicySchema = z
  .strictObject({
    neutral: z
      .number()
      .positive()
      .optional()
      .describe('Half the width of the neutral band of the net score; 0.5 by default.'),
    scales: z
      .record(z.string(), z.number().positive())
      .optional()
      .describe('The change of an indicator worth one point, per indicator id.'),
    offsets: z
      .array(offsetRule)
      .optional()
      .describe('Rules that lower a finding when the trade-off justifies it; never raise one.'),
    never: z
      .array(z.string())
      .optional()
      .describe(
        'Checks, finding kinds, indicators, or aspects never offset; a worse listed indicator cancels every offset.',
      ),
    require: z
      .array(requirementSchema)
      .optional()
      .describe(
        'What each work type must meet, raising a finding when it does not; replaces the built-in requirements, `[]` turns them off.',
      ),
    normalize: normalizeSchema.optional(),
    judge: z
      .boolean()
      .optional()
      .describe(
        'Ask a bounded `judge-tradeoff` call whether the intent justifies a neutral trade-off; off by default.',
      ),
  })
  .describe('Trade-off judgment: the net score of every indicator delta, and offsetting rules.');

export type TradeoffPolicy = z.infer<typeof tradeoffPolicySchema>;
export type OffsetRule = z.infer<typeof offsetRule>;

/** The net score's neutral band when the policy sets none. */
export const defaultNeutralBand = 0.5;

/** How much one scale of an indicator counts per aspect weight. */
export const weightFactors: Record<Weight, number> = {
  critical: 3,
  high: 2,
  normal: 1,
  low: 0.5,
};

/** One scale of an informational metric per unit, when the policy sets none. */
export const defaultScales: Readonly<Record<string, number>> = {
  lines: 100,
  files: 5,
  cyclomatic: 10,
  cognitive: 10,
};

/**
 * Never offset whatever the policy says: failures, features, behavior, reviews, coverage, security,
 * the exported API, and the trade-off's own requirements.
 */
export const builtInNever: readonly string[] = [
  'ci',
  'features',
  'runtime',
  'review',
  'coverage',
  'security',
  'api',
  'tradeoff',
];

/** The most one indicator adds to the net score either way, in scales before its weight. */
export const scoreCap = 3;
