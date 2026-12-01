import { z } from 'zod';
import { origins, type Origin } from '../flow/change.ts';

/** Runtime methods chosen per change; claim cases always run. */
export type SelectableMethod = 'smoke' | 'differential';

/** What selection reads about a change: its origin and, for Improve, the rule its branch names. */
export interface SelectionChange {
  origin: Origin;
  /** The slug of the rule an Improve branch fixes, such as `unused-file`. */
  improveRule?: string | undefined;
}

/** A method's checks, alone or with the origins it runs for. */
export type RuntimeMethodConfig<T> =
  readonly T[] | { origins?: readonly Origin[] | undefined; checks: readonly T[] };

/** The origins each method runs for when its config names none. */
export const defaultMethodOrigins: Record<SelectableMethod, readonly Origin[]> = {
  smoke: ['improve', 'dependency'],
  differential: ['improve', 'dependency'],
};

/** The modules whose Improve changes a method runs for by default; every module when absent. */
export const defaultImproveModules: Partial<Record<SelectableMethod, readonly string[]>> = {
  smoke: ['unused'],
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

/**
 * Why `method` does not run for `change`; `undefined` when it does. Configured origins run for every
 * change of theirs; the defaults narrow Improve to the method's modules.
 */
export function unselectedReason<T>(
  method: SelectableMethod,
  change: SelectionChange,
  config: RuntimeMethodConfig<T> | undefined,
): string | undefined {
  const configured = config && !isChecksOnly(config) ? config.origins : undefined;
  const selected = configured ?? defaultMethodOrigins[method];
  const modules = configured ? undefined : defaultImproveModules[method];
  if (selected.includes(change.origin) && fixesModule(change, modules)) return undefined;
  const runFor =
    selected.length > 0 ? `run for ${describe(selected, modules)} changes` : 'run for no change';
  const scope = selected.includes(change.origin) ? `for every ${change.origin} change` : 'here';
  return `${method} checks ${runFor}; add \`${change.origin}\` to \`verify.runtime.${method}.origins\` to run them ${scope}`;
}

function fixesModule(change: SelectionChange, modules: readonly string[] | undefined): boolean {
  if (change.origin !== 'improve' || modules === undefined) return true;
  const rule = change.improveRule ?? '';
  return modules.some((module) => rule === module || rule.startsWith(`${module}-`));
}

function describe(selected: readonly Origin[], modules: readonly string[] | undefined): string {
  const named = selected.map((origin) =>
    origin === 'improve' && modules ? `improve (${modules.join(', ')} rules)` : origin,
  );
  return named.join(' and ');
}

function isChecksOnly<T>(method: RuntimeMethodConfig<T>): method is readonly T[] {
  return Array.isArray(method);
}
