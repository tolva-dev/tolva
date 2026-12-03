import { z } from 'zod';

export const normalizeSchema = z
  .strictObject({
    workTypes: z
      .array(z.string())
      .optional()
      .describe(
        'The work types whose size-like indicators are scored against the change; `[feature-slice]` by default, `[]` for none.',
      ),
    origins: z
      .array(z.string())
      .optional()
      .describe(
        'The origins whose pull requests no work type was given to are scored the same way; `[human, build]` by default.',
      ),
    indicators: z
      .array(z.string())
      .optional()
      .describe(
        'Indicator ids or groups scored against the change; the indicators whose metric is `kind: size` by default, `[]` for none.',
      ),
  })
  .describe(
    'Score size-like indicators of work that adds capability against the growth of the code, not by their absolute delta.',
  );

export type NormalizePolicy = z.infer<typeof normalizeSchema>;

/** The indicator whose growth every size-like indicator is measured against. */
export const sizeReference = 'metrics/code-lines';

/** Work types that add capability, so their growth is intended. */
export const defaultNormalizedWorkTypes: readonly string[] = ['feature-slice'];

/** Origins whose untyped pull requests are taken to add capability. */
export const defaultNormalizedOrigins: readonly string[] = ['human', 'build'];
