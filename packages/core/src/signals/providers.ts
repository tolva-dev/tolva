import type { Module, ProviderContext } from '../contracts/module.ts';

export interface ProviderRun {
  outputs: ReadonlyMap<string, unknown>;
  /** The error message of each provider that threw, by provider id. */
  failures: ReadonlyMap<string, string>;
}

export interface ModuleStatus {
  id: string;
  status: 'ran' | 'skipped';
  reason?: string;
}

/** Runs each distinct provider once; one that throws is recorded instead of failing the check. */
export async function runProviders(
  modules: readonly Module[],
  context: ProviderContext,
): Promise<ProviderRun> {
  const providers = [
    ...new Map(modules.flatMap((m) => m.providers).map((p) => [p.id, p])).values(),
  ];
  const settled = await Promise.allSettled(providers.map((provider) => provider.run(context)));
  const entries = providers.map((provider, index) => [provider.id, settled[index]] as const);
  return {
    outputs: new Map(entries.map(([id, result]) => [id, valueOf(result)])),
    failures: new Map(entries.flatMap(([id, result]) => failureOf(id, result))),
  };
}

/** The status with the module skipped when one of its providers failed. */
export function withFailures(
  status: ModuleStatus,
  ran: readonly Module[],
  failures: ReadonlyMap<string, string>,
): ModuleStatus {
  const module = ran.find((candidate) => candidate.id === status.id);
  const failed = module && failedProvider(module, failures);
  if (!failed) return status;
  return { id: status.id, status: 'skipped', reason: `${failed} failed: ${failures.get(failed)}` };
}

export function failedProvider(module: Module, failures: ReadonlyMap<string, string>) {
  return module.providers.map((provider) => provider.id).find((id) => failures.has(id));
}

function valueOf(result: PromiseSettledResult<unknown> | undefined): unknown {
  return result?.status === 'fulfilled' ? result.value : undefined;
}

function failureOf(id: string, result: PromiseSettledResult<unknown> | undefined) {
  if (result?.status !== 'rejected') return [];
  const reason: unknown = result.reason;
  return [[id, reason instanceof Error ? reason.message : String(reason)] as const];
}
