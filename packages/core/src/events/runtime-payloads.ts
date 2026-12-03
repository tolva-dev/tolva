import { z } from 'zod';

export const runtimeSides = ['head', 'base'] as const;
export const runtimeResultValues = ['pass', 'fail', 'error'] as const;

export type RuntimeSide = (typeof runtimeSides)[number];
export type RuntimeResult = (typeof runtimeResultValues)[number];

const side = z.enum(runtimeSides);
const result = z.enum(runtimeResultValues);
/** Where the runs' output was kept, relative to the recordings directory. */
const recordings = z.array(z.string()).optional();

/** A feature claim's cases on one side: `fail` when any case failed, `error` when none could run. */
export const claimResultPayload = z.object({
  feature: z.string(),
  claim: z.string(),
  side,
  result,
  /** Why it failed or errored: the first failing case's reason, or the setup's. */
  reason: z.string().optional(),
  recordings,
});

/** A smoke check on one side, as `claim/result` is for a claim. */
export const smokeResultPayload = z.object({
  name: z.string(),
  side,
  result,
  reason: z.string().optional(),
  recordings,
});

export const differentialResultValues = ['same', 'changed', 'error'] as const;

/** A differential check on one input, compared between base and head. */
export const differentialResultPayload = z.object({
  name: z.string(),
  /** The input's path on the base branch; none for a check without inputs. */
  input: z.string().optional(),
  result: z.enum(differentialResultValues),
  /** How the outputs differ, or why the check could not run. */
  reason: z.string().optional(),
  recordings,
});
