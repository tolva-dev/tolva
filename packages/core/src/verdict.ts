import { z } from 'zod';

export const verdictResults = ['pass', 'fail', 'error'] as const;

export const evidence = z.object({
  kind: z.string(),
  summary: z.string(),
  ref: z.string().optional(),
});

export const verdict = z.object({
  check: z.string(),
  sha: z.string(),
  result: z.enum(verdictResults),
  evidence: z.array(evidence),
});

export type Evidence = z.infer<typeof evidence>;
export type Verdict = z.infer<typeof verdict>;
