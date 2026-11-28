import { z } from 'zod';

export const task = z.discriminatedUnion('origin', [
  z.object({ origin: z.literal('feature'), repo: z.string(), feature: z.string() }),
  z.object({ origin: z.literal('signal'), repo: z.string(), fingerprints: z.array(z.string()) }),
]);

export type Task = z.infer<typeof task>;
