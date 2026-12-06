import { z } from 'zod';

/** Which try of a task an `agent/task` or `agent/report` belongs to; absent for a single attempt. */
export const attemptIndex = z.int().nonnegative().optional();

/** One attempt as the strategy judged it: who ran it, how its gate ended, what best-of-N compared. */
const attempt = z.object({
  index: z.int().nonnegative(),
  agent: z.string(),
  status: z.enum(['passed', 'failed']),
  detail: z.string().optional(),
  newSignals: z.int().nonnegative().optional(),
  diffLines: z.int().nonnegative().optional(),
});

/**
 * How the attempts of one task ended: every attempt, the one kept (`chosen`), the attempts the
 * budget skipped, and for a panel the findings it kept, refuted, disputed, or could not verify.
 */
export const attemptResultPayload = z.object({
  stage: z.string(),
  step: z.string(),
  strategy: z.enum(['retry', 'best-of', 'panel', 'climb']),
  attempts: z.array(attempt),
  chosen: z.int().nonnegative().optional(),
  skipped: z.object({ attempts: z.int().positive(), reason: z.string() }).optional(),
  findings: z
    .object({
      confirmed: z.int().nonnegative(),
      refuted: z.int().nonnegative(),
      disputed: z.int().nonnegative(),
      unverified: z.int().nonnegative(),
    })
    .optional(),
});

export type AttemptResult = z.infer<typeof attemptResultPayload>;
