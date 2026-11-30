import { z } from 'zod';
import { origins, type Origin } from '../flow/change.ts';

/** Runtime methods chosen per origin; claim cases always run. */
export type SelectableMethod = 'smoke' | 'differential';

/** A method's checks, alone or with the origins it runs for. */
export type RuntimeMethodConfig<T> =
  readonly T[] | { origins?: readonly Origin[] | undefined; checks: readonly T[] };

/** The origins each method runs for when its config names none. */
export const defaultMethodOrigins: Record<SelectableMethod, readonly Origin[]> = {
  smoke: ['improve', 'dependency'],
  differential: ['improve', 'dependency'],
};

/** `checks`, or `{ origins, checks }` to choose the origins the method runs for. */
export function runtimeMethodSchema<T extends z.ZodType>(checks: z.ZodArray<T>) {
  return z.union([
    checks,
    z.strictObject({ origins: z.array(z.enum(origins)).optional(), checks }),
  ]);
}

/** The checks a method declares, whichever form its config takes. */
export function declaredChecks<T>(method: RuntimeMethodConfig<T> | undefined): readonly T[] {
  if (method === undefined) return [];
  return isChecksOnly(method) ? method : method.checks;
}

/** Why `method` does not run for a change of `origin`; `undefined` when it does. */
export function unselectedReason<T>(
  method: SelectableMethod,
  origin: Origin,
  config: RuntimeMethodConfig<T> | undefined,
): string | undefined {
  const selected =
    (config && !isChecksOnly(config) && config.origins) || defaultMethodOrigins[method];
  if (selected.includes(origin)) return undefined;
  const runFor =
    selected.length > 0 ? `run for ${selected.join(' and ')} changes` : 'run for no change';
  return `${method} checks ${runFor}; add \`${origin}\` to \`verify.runtime.${method}.origins\` to run them here`;
}

function isChecksOnly<T>(method: RuntimeMethodConfig<T>): method is readonly T[] {
  return Array.isArray(method);
}
