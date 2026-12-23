import { z } from 'zod';

export const origins = ['build', 'improve', 'learn', 'dependency', 'human'] as const;

export const change = z.object({
  repo: z.string(),
  number: z.int().positive(),
  head: z.string(),
  base: z.string(),
  origin: z.enum(origins),
  author: z.string(),
});

export type Origin = (typeof origins)[number];
export type Change = z.infer<typeof change>;
