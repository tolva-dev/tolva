import type { Module, Provider, ProviderContext, Rule } from '../contracts/module.ts';
import type { CheckOptions } from './check.ts';
import type { ModuleStatus } from './providers.ts';
import { missingRequirement } from './requirements.ts';

/** Whether a module runs here, and which of its providers. */
export interface Readiness {
  module: Module;
  status: ModuleStatus;
  /** The providers that run: applicable, with their own requirements met. */
  providers: Provider[];
}

export async function readinessOf(
  module: Module,
  options: CheckOptions,
  context: ProviderContext,
): Promise<Readiness> {
  const skip = (reason: string) => ({ module, status: skipped(module, reason), providers: [] });
  const blocked = await moduleBlocked(module, options, context);
  if (blocked) return skip(blocked);
  const { providers, skippedProviders } = await providerReadiness(module, options, context);
  if (module.providers.length > 0 && providers.length === 0)
    return skip(skippedProviders.map((each) => each.reason).join('; ') || 'not applicable');
  const status: ModuleStatus = { id: module.id, status: 'ran' };
  return { module, status: withSkipped(status, skippedProviders), providers };
}

export function selectedRules(module: Module, select: readonly string[] | undefined): Rule[] {
  if (!select || select.length === 0 || select.includes(module.id)) return module.rules;
  return module.rules.filter((rule) => select.includes(rule.id));
}

async function moduleBlocked(
  module: Module,
  { config, facts, ecosystems = [], select }: CheckOptions,
  context: ProviderContext,
): Promise<string | undefined> {
  if (config?.[module.id] === false) return 'disabled';
  if (!module.appliesTo(facts, ecosystems)) return 'not applicable';
  if (selectedRules(module, select).length === 0) return 'not selected';
  return missingRequirement(module, module, context, config?.[module.id]);
}

async function providerReadiness(
  module: Module,
  { config, facts, ecosystems = [] }: CheckOptions,
  context: ProviderContext,
) {
  const applicable = module.providers.filter((p) => p.appliesTo?.(facts, ecosystems) ?? true);
  const reasons = await Promise.all(
    applicable.map((provider) =>
      missingRequirement(module, provider, context, config?.[module.id]),
    ),
  );
  const checked = applicable.map((provider, index) => ({ provider, reason: reasons[index] }));
  const standby = onStandby(checked);
  const considered = checked.filter(({ provider }) => !standby.has(provider.id));
  const providers = considered.filter(({ reason }) => reason === undefined).map((c) => c.provider);
  const skippedProviders = considered.flatMap(({ provider, reason }) =>
    reason === undefined ? [] : [{ id: provider.id, reason }],
  );
  return { providers, skippedProviders };
}

/** Fallback providers whose primary provider can run: they neither run nor count as skipped. */
function onStandby(checked: { provider: Provider; reason: string | undefined }[]): Set<string> {
  const ready = new Set(checked.filter((c) => c.reason === undefined).map((c) => c.provider.id));
  const fallbacks = checked.map((c) => c.provider).filter((p) => p.fallbackFor !== undefined);
  return new Set(fallbacks.filter((p) => ready.has(p.fallbackFor ?? '')).map((p) => p.id));
}

function skipped(module: Module, reason: string): ModuleStatus {
  return { id: module.id, status: 'skipped', reason };
}

function withSkipped(status: ModuleStatus, skippedProviders: ModuleStatus['skippedProviders']) {
  return skippedProviders?.length ? { ...status, skippedProviders } : status;
}
