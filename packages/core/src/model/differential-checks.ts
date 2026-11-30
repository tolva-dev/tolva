import { z } from 'zod';
import { unsafePatternReason } from './safe-pattern.ts';

const safePattern = z
  .string()
  .min(1)
  .superRefine((pattern, ctx) => {
    const reason = unsafePatternReason(pattern);
    if (reason) ctx.addIssue({ code: 'custom', message: `\`${pattern}\` ${reason}` });
  });

/** Noise taken out of both outputs before comparing: a regular expression or a plain text. */
export const normalizerSchema = z.union([
  z.strictObject({ pattern: safePattern, replace: z.string().default('') }),
  z.strictObject({ text: z.string().min(1), replace: z.string().default('') }),
]);

/** A command run on base and head with the same inputs, whose outputs must not differ. */
export const differentialCheckSchema = z
  .strictObject({
    name: z.string().min(1),
    run: z.string().min(1),
    inputs: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]).optional(),
    compare: z.enum(['stdout', 'files']),
    normalize: z.array(normalizerSchema).optional(),
    timeoutSeconds: z.number().positive().optional(),
  })
  .refine((check) => check.inputs === undefined || check.run.includes('{input}'), {
    message: 'a check with `inputs` has to pass `{input}` in `run`',
  })
  .refine((check) => check.compare !== 'files' || check.run.includes('{out}'), {
    message: 'a check comparing `files` has to pass `{out}` in `run`',
  });

export const differentialChecksSchema = z.array(differentialCheckSchema);

export type Normalizer = z.infer<typeof normalizerSchema>;
export type DifferentialCheck = z.infer<typeof differentialCheckSchema>;

/** `text` with each normalizer applied in order; patterns replace every match, `^`/`$` per line. */
export function normalized(text: string, normalizers: readonly Normalizer[]): string {
  return normalizers.reduce(
    (out, each) =>
      'pattern' in each
        ? out.replace(new RegExp(each.pattern, 'gm'), each.replace)
        : out.replaceAll(each.text, () => each.replace),
    text,
  );
}
