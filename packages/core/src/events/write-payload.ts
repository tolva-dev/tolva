import { z } from 'zod';

const expected = z.object({
  head: z.string().optional(),
  base: z.string().optional(),
  labels: z.array(z.string()).readonly().optional(),
  ref: z.string().nullable().optional(),
  revision: z.string().optional(),
});

/** The `write` event: one per write a command performed or dropped, with its outcome. */
export const writePayload = z.object({
  kind: z.string(),
  as: z.enum(['tolva', 'person']),
  /** The resolved identity in words; never a token. */
  identity: z.string().optional(),
  expected,
  observed: expected
    .omit({ ref: true })
    .extend({ held: z.string().optional(), open: z.boolean().optional() })
    .optional(),
  outcome: z.enum([
    'applied',
    'unchanged',
    'stale',
    'held',
    'limited',
    'refused',
    'dry-run',
    'failed',
  ]),
  /** The URL or SHA the forge returned. */
  ref: z.string().optional(),
  /** The number of the issue or pull request a create opened. */
  number: z.int().positive().optional(),
  reason: z.string().optional(),
  /** The rendered payload, as written. */
  payload: z.record(z.string(), z.unknown()),
  source: z.object({
    command: z.string(),
    action: z.string().optional(),
    intent: z.string().optional(),
  }),
});
