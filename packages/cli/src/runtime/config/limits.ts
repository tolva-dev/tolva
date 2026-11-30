import { agentKindNames, writeLimitNames } from '@tolva/core';
import { z } from 'zod';

const callBudget = z
  .strictObject({
    timeoutMs: z.number().int().positive(),
    maxCostUsd: z.number().positive(),
  })
  .partial();

export const dailyBudget = z
  .strictObject({
    calls: z.number().int().nonnegative(),
    costUsd: z.number().nonnegative(),
  })
  .partial();

/** `agents.budget`: per call, per agent kind, and per repository and day, by kind of work. */
export const budgetConfig = callBudget
  .extend({
    kinds: z.partialRecord(z.enum(agentKindNames), callBudget),
    daily: dailyBudget.extend({ kinds: z.record(z.string(), dailyBudget).optional() }),
  })
  .partial()
  .optional();

/** `writes`: rate limits per kind of write, by the limit's name. */
export const writesConfig = z
  .strictObject({
    limits: z.partialRecord(z.enum(writeLimitNames), z.number().int().nonnegative()),
  })
  .partial()
  .optional();
