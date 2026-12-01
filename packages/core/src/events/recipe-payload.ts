import { z } from 'zod';
import { attemptResultPayload } from './attempt-payload.ts';

/** What a recipe step showed, such as the failing test a reproduction wrote. */
const evidence = z.object({ kind: z.string(), detail: z.string(), paths: z.array(z.string()) });

/** One step of the recipe as it ended: its gate, the attempt kept, and its evidence. */
const step = z.object({
  step: z.string(),
  status: z.enum(['passed', 'failed', 'skipped']),
  detail: z.string().optional(),
  agent: z.string().optional(),
  attempt: z.int().nonnegative().optional(),
  evidence: z.array(evidence),
});

/**
 * The recipe behind a pull request tolva opened, recorded on the pull request at the commit it
 * opened: every step's gate and evidence, how each step's attempts were chosen, the test command
 * the gates ran, and the subject its agent calls and attempts are recorded on.
 */
export const recipeResultPayload = z.object({
  stage: z.string(),
  recipe: z.string(),
  workType: z.string().optional(),
  test: z.string().optional(),
  calls: z.string(),
  steps: z.array(step),
  attempts: z.array(attemptResultPayload.omit({ stage: true, findings: true })),
});

export type RecipeResult = z.infer<typeof recipeResultPayload>;
