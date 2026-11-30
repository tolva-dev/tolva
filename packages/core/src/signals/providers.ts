import type { Provider, ProviderContext, Rule } from '../contracts/module.ts';
import type { Readiness } from './readiness.ts';

export interface ProviderRun {
  /** The output of each provider that ran, by provider id; one that threw is left out. */
  outputs: ReadonlyMap<string, unknown>;
  /** The error message of each provider that threw, by provider id. */
  failures: ReadonlyMap<string, string>;
}

export interface ModuleStatus {
  id: string;
  status: 'ran' | 'skipped';
  reason?: string;
  /** Providers of a module that ran which did not run themselves, or threw, with why. */
  skippedProviders?: { id: string; reason: string }[];
}

/**
 * Runs each distinct provider once, with the config section of the module it runs for; one that
 * throws is recorded instead of failing the check.
 */
export async function runProviders(
  all: readonly { provider: Provider; config: unknown }[],
  context: Omit<ProviderContext, 'config'>,
): Promise<ProviderRun> {
  const runs = [...new Map(all.map((run) => [run.provider.id, run])).values()];
  const providers = runs.map((run) => run.provider);
  const settled = await Promise.allSettled(
    runs.map(({ provider, config }) => provider.run({ ...context, config })),
  );
  const entries = providers.map((provider, index) => [provider.id, settled[index]] as const);
  return {
    outputs: new Map(entries.flatMap(([id, result]) => outputOf(id, result))),
    failures: new Map(entries.flatMap(([id, result]) => failureOf(id, result))),
  };
}

/**
 * The status with the providers that threw listed as skipped, with the error; the module is
 * skipped only when every provider it ran threw.
 */
export function withFailures(
  { status, providers }: Readiness,
  failures: ReadonlyMap<string, string>,
): ModuleStatus {
  const failed = failedProviders(providers, failures);
  if (failed.length === 0) return status;
  if (failed.length === providers.length)
    return { id: status.id, status: 'skipped', reason: failed.map(failureReason).join('; ') };
  const skippedProviders = [
    ...(status.skippedProviders ?? []),
    ...failed.map(({ id, error }) => ({ id, reason: `failed: ${error}` })),
  ];
  return { ...status, skippedProviders };
}

/** Whether a rule reads no provider that threw, and reads one that ran when it reads any. */
export function ruleRuns(rule: Rule, { outputs, failures }: ProviderRun): boolean {
  if (rule.uses.some((id) => failures.has(id))) return false;
  return rule.uses.length === 0 || rule.uses.some((id) => outputs.has(id));
}

function failedProviders(providers: readonly Provider[], failures: ReadonlyMap<string, string>) {
  return providers.flatMap(({ id }) => {
    const error = failures.get(id);
    return error === undefined ? [] : [{ id, error }];
  });
}

function failureReason({ id, error }: { id: string; error: string }): string {
  return `${id} failed: ${error}`;
}

function outputOf(id: string, result: PromiseSettledResult<unknown> | undefined) {
  return result?.status === 'fulfilled' ? [[id, result.value] as const] : [];
}

function failureOf(id: string, result: PromiseSettledResult<unknown> | undefined) {
  if (result?.status !== 'rejected') return [];
  const reason: unknown = result.reason;
  return [[id, reason instanceof Error ? reason.message : String(reason)] as const];
}
