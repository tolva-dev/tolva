import { z } from 'zod';

/** `revise:` in `.tolva/config.yml`: what Revise pushes and fixes, and the repository's commands. */
export const reviseConfig = z
  .strictObject({
    push: z.array(z.enum(['human', 'build', 'improve', 'learn'])).optional(),
    fix: z.array(z.string()).optional(),
    lockfile: z.string().optional(),
    test: z.string().optional(),
    bench: z
      .string()
      .optional()
      .describe(
        'A shell command that runs the benchmarks and prints a tolva-bench file; the perf recipe runs it on the base and on every change. Read from the default branch only.',
      ),
    profile: z
      .string()
      .optional()
      .describe(
        "A shell command whose output (such as an engine's timings) is attached to the perf recipe's agent task as data. Read from the default branch only.",
      ),
    attempts: z.number().int().positive().optional(),
    refreshBehind: z
      .number()
      .int()
      .positive()
      .optional()
      .describe(
        "Bring the base into tolva's own green pull requests (Build, Improve, Learn) once they are this many commits behind it, so Verify judges them against the current base. Off when unset.",
      ),
  })
  .optional();
