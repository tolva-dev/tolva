import { z } from 'zod';
import { recordSchema, type RunnableCase } from './claim-cases.ts';

/** A command exercising an entry point of the app or CLI, and what it must exit with and print. */
export const smokeCheckSchema = z.strictObject({
  name: z.string().min(1),
  run: z.string().min(1),
  expect: z
    .strictObject({ exit: z.number().int().optional(), stdout: z.string().optional() })
    .optional(),
  timeoutSeconds: z.number().positive().optional(),
  record: recordSchema.optional(),
});

export const smokeChecksSchema = z.array(smokeCheckSchema);

export type SmokeCheck = z.infer<typeof smokeCheckSchema>;

/** The smoke check as a case for the claim-case runner. */
export function smokeCase(check: SmokeCheck): RunnableCase {
  return {
    run: check.run,
    ...check.expect,
    ...(check.timeoutSeconds !== undefined && { timeoutSeconds: check.timeoutSeconds }),
    ...(check.record && { record: check.record }),
  };
}
