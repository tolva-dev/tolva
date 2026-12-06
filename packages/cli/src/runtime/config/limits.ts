import { agentKindNames, writeLimitNames } from '@tolva/core';
import { z } from 'zod';

const callBudget = z
  .strictObject({
    timeoutMs: z.number().int().positive(),
    maxCostUsd: z.number().positive(),
  })
  .partial();

const dailyBudget = z
  .strictObject({
    calls: z.number().int().nonnegative(),
    costUsd: z.number().nonnegative(),
  })
  .partial();

export const budgetConfig = callBudget
  .extend({
    kinds: z.partialRecord(z.enum(agentKindNames), callBudget),
    daily: dailyBudget.extend({ kinds: z.record(z.string(), dailyBudget).optional() }),
    monthly: dailyBudget.describe(
      'Per repository and UTC calendar month; the daemon starts no model work past it.',
    ),
  })
  .partial()
  .optional()
  .describe('Per call, per agent kind, per repository and day by kind of work, and per month.');

/** `scheduler.budget`: machine-wide per UTC day, and per calendar month as `monthly`. */
export const machineBudget = dailyBudget.extend({ monthly: dailyBudget.optional() });

export const writesConfig = z
  .strictObject({
    limits: z.partialRecord(z.enum(writeLimitNames), z.number().int().nonnegative()),
  })
  .partial()
  .optional()
  .describe("Rate limits per kind of write, by the limit's name.");
