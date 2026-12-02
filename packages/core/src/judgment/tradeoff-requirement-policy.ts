import { z } from 'zod';

const oneOrMany = z.union([z.string(), z.array(z.string())]);

export const requirementSchema = z
  .strictObject({
    workType: oneOrMany.describe('The work types the requirement holds for.'),
    notWorse: oneOrMany
      .optional()
      .describe('Indicator ids or groups that must not get worse by more than `slack` scales.'),
    improves: oneOrMany
      .optional()
      .describe(
        'Indicator ids that must improve; `rule` names the indicator of the Improve rule the pull request fixes.',
      ),
    slack: z
      .number()
      .nonnegative()
      .optional()
      .describe('How many of its scales a `notWorse` indicator may get worse by; 0 by default.'),
  })
  .describe('What a work type must meet; an unmet one raises `tradeoff/requirement-unmet`.');

export type Requirement = z.infer<typeof requirementSchema>;

/** The indicator `improves: rule` stands for: the one of the Improve rule the change fixes. */
export const improveRuleToken = 'rule';

/**
 * Requirements when the policy sets none: a refactor keeps cognitive complexity and import cycles
 * from growing, and a signal fix lowers its own rule's indicator. Cyclomatic totals are left out,
 * since extracting a function adds one by itself.
 */
export const defaultRequirements: readonly Requirement[] = [
  { workType: 'refactor', notWorse: ['complexity/cognitive-total', 'graph/cycles'] },
  { workType: 'signal-fix', improves: [improveRuleToken] },
];
