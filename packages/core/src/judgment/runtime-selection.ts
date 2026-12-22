import { z } from 'zod';
import { origins, type Origin } from '../flow/change.ts';
import type { UpdateType } from './land-policy.ts';

/** Runtime methods chosen per change; claim cases always run. */
export type SelectableMethod = 'smoke' | 'differential';

/**
 * What selection reads about a change: its origin, for Improve the rule its branch names, and for a
 * dependency update its semver jump.
 */
export interface SelectionChange {
  origin: Origin;
  /** The slug of the rule an Improve branch fixes, such as `unused-file`. */
  improveRule?: string | undefined;
  /** The largest semver jump among a dependency change's updates; `unknown` when unread. */
  dependencyJump?: UpdateType | undefined;
}

/** The part of an origin a method runs for by default; the whole origin when a field is absent. */
export interface DefaultScope {
  /** The modules whose Improve changes it runs for. */
  improveModules?: readonly string[];
  /** The semver jumps of the dependency updates it runs for. */
  dependencyJumps?: readonly UpdateType[];
}

/** A method's checks, alone or with the origins it runs for. */
export type RuntimeMethodConfig<T> =
  readonly T[] | { origins?: readonly Origin[] | undefined; checks: readonly T[] };

/** The origins each method runs for when its config names none. */
export const defaultMethodOrigins: Record<SelectableMethod, readonly Origin[]> = {
  smoke: ['improve', 'dependency'],
  differential: ['improve', 'dependency'],
};

/**
 * The Improve modules whose fixes restructure code that must keep behaving the same, rather than
 * delete it, fix configuration, or change behavior on purpose; `bench` fixes make code faster.
 */
export const refactoringModules: readonly string[] = [
  'complexity',
  'duplicates',
  'metrics',
  'bench',
];

/** What of their origins the methods run for when their config names no origins. */
export const defaultScopes: Record<SelectableMethod, DefaultScope> = {
  smoke: { improveModules: ['unused'] },
  differential: { improveModules: refactoringModules, dependencyJumps: ['major'] },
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
 * change of theirs; the defaults narrow Improve and dependency changes to the method's scope.
 */
export function unselectedReason<T>(
  method: SelectableMethod,
  change: SelectionChange,
  config: RuntimeMethodConfig<T> | undefined,
): string | undefined {
  const configured = config && !isChecksOnly(config) ? config.origins : undefined;
  const selected = configured ?? defaultMethodOrigins[method];
  const scope = configured ? {} : defaultScopes[method];
  if (selected.includes(change.origin) && inScope(change, scope)) return undefined;
  const runFor =
    selected.length > 0 ? `run for ${describe(selected, scope)} changes` : 'run for no change';
  const where = selected.includes(change.origin) ? `for every ${change.origin} change` : 'here';
  return `${method} checks ${runFor}; add \`${change.origin}\` to \`verify.runtime.${method}.origins\` to run them ${where}`;
}

function inScope(change: SelectionChange, { improveModules, dependencyJumps }: DefaultScope) {
  if (change.origin === 'improve' && improveModules) return fixesModule(change, improveModules);
  if (change.origin === 'dependency' && dependencyJumps)
    return dependencyJumps.includes(change.dependencyJump ?? 'unknown');
  return true;
}

function fixesModule(change: SelectionChange, modules: readonly string[]): boolean {
  const rule = change.improveRule ?? '';
  return modules.some((module) => rule === module || rule.startsWith(`${module}-`));
}

function describe(selected: readonly Origin[], scope: DefaultScope): string {
  const named = selected.map((origin) => {
    if (origin === 'improve' && scope.improveModules)
      return `improve (${scope.improveModules.join(', ')} rules)`;
    if (origin === 'dependency' && scope.dependencyJumps)
      return `dependency (${scope.dependencyJumps.join(', ')} updates)`;
    return origin;
  });
  return named.join(' and ');
}

function isChecksOnly<T>(method: RuntimeMethodConfig<T>): method is readonly T[] {
  return Array.isArray(method);
}
