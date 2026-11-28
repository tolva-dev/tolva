import { z } from 'zod';

export const trustLevels = ['L0', 'L1', 'L2'] as const;
export const policyActions = ['comment', 'block', 'merge'] as const;

export const policyEntry = z.object({
  match: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  require: z.array(z.string()),
  action: z.enum(policyActions),
  level: z.enum(trustLevels),
});

export const policy = z.array(policyEntry);

export type PolicyEntry = z.infer<typeof policyEntry>;
export type Policy = z.infer<typeof policy>;
