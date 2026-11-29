import { z } from 'zod';

export const effect = z.object({
  kind: z.string(),
  target: z.string(),
  applied: z.boolean(),
  ref: z.string().optional(),
});

export const commandError = z.object({
  message: z.string(),
  code: z.string().optional(),
});

export const envelope = z.object({
  schema: z.string().regex(/^tolva\.[a-z]+\.[a-z-]+\/v\d+$/),
  repo: z.string().optional(),
  commit: z.string().optional(),
  result: z.unknown(),
  effects: z.array(effect),
  errors: z.array(commandError),
});

export type Effect = z.infer<typeof effect>;
export type CommandError = z.infer<typeof commandError>;
export type Envelope = z.infer<typeof envelope>;
