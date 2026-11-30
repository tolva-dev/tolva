import type { Provider, ProviderContext } from '../contracts/module.ts';
import type { Readiness } from './readiness.ts';

export interface ProviderRun {
  outputs: ReadonlyMap<string, unknown>;
  /** The error message of each provider that threw, by provider id. */
  failures: ReadonlyMap<string, string>;
}

export interface ModuleStatus {
  id: string;
  status: 'ran' | 'skipped';
  reason?: string;
  /** Providers of a module that ran which did not run themselves, with why. */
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
    outputs: new Map(entries.map(([id, result]) => [id, valueOf(result)])),
    failures: new Map(entries.flatMap(([id, result]) => failureOf(id, result))),
  };
}

/** The status with the module skipped when one of the providers it ran failed. */
export function withFailures(
  { status, providers }: Readiness,
  failures: ReadonlyMap<string, string>,
): ModuleStatus {
  const failed = failedProvider(providers, failures);
  if (!failed) return status;
  return { id: status.id, status: 'skipped', reason: `${failed} failed: ${failures.get(failed)}` };
}

export function failedProvider(
  providers: readonly Provider[],
  failures: ReadonlyMap<string, string>,
) {
  return providers.map((provider) => provider.id).find((id) => failures.has(id));
}

function valueOf(result: PromiseSettledResult<unknown> | undefined): unknown {
  return result?.status === 'fulfilled' ? result.value : undefined;
}

function failureOf(id: string, result: PromiseSettledResult<unknown> | undefined) {
  if (result?.status !== 'rejected') return [];
  const reason: unknown = result.reason;
  return [[id, reason instanceof Error ? reason.message : String(reason)] as const];
}
