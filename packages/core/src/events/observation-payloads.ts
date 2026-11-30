import { z } from 'zod';

const severity = z.enum(['low', 'medium', 'high']);
const indicatorStatus = z.enum(['ok', 'dip', 'near', 'breach']);

/** The signals one measurement saw: the full set only when the digest changed, and until pruned. */
export const signalSnapshot = z.object({
  digest: z.string(),
  /** Signal count per rule id. */
  counts: z.record(z.string(), z.int().nonnegative()),
  signals: z.array(z.object({ rule: z.string(), fingerprint: z.string(), severity })).optional(),
});

/** One indicator measured on a commit or a pull request head, with the base's status if any. */
export const indicatorValue = z.object({
  indicator: z.string(),
  value: z.number(),
  status: indicatorStatus,
  base: z.number().nullable().optional(),
  baseStatus: indicatorStatus.nullable(),
});

/** A decision tolva asked people, where it asked it, and what happens without an answer. */
export const decisionAsked = z.object({
  id: z.string(),
  topic: z.string(),
  /** The decision's subject as text, which may name what an event subject cannot (`indicator/<id>`). */
  about: z.string(),
  question: z.string(),
  options: z.array(z.string()),
  default: z.object({ verb: z.string(), afterDays: z.number().positive().optional() }),
  /** Where people answer: `issue/12` or `pull/154`. */
  where: z.string(),
});
