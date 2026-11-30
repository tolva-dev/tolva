import type { ArtifactSource } from '../contracts/artifacts.ts';
import type { Module } from '../contracts/module.ts';
import type { ToolSource } from '../contracts/plugin.ts';

/**
 * Why a module cannot run here: an opt-in its config does not give, a missing CI artifact or tool,
 * or undefined when it can.
 */
export async function missingRequirement(
  module: Module,
  artifacts: ArtifactSource,
  tools: ToolSource,
  config?: unknown,
): Promise<string | undefined> {
  if (!optedIn(module, config)) return optInReason(module);
  const missing = await missingArtifacts(module, artifacts);
  if (missing.length > 0) return `missing artifact ${missing.join(', ')}`;
  const reasons = await Promise.all((module.requires?.tools ?? []).map((t) => tools.missing(t)));
  return reasons.find((reason) => reason !== undefined);
}

/** Whether the module's config section gives the opt-in it requires, if any. */
export function optedIn(module: Module, config: unknown): boolean {
  const key = module.requires?.optIn;
  return key === undefined || (config as Record<string, unknown> | undefined)?.[key] === true;
}

function optInReason(module: Module): string {
  return `opt-in: set modules.${module.id}.${module.requires?.optIn}: true to run it`;
}

async function missingArtifacts(module: Module, artifacts: ArtifactSource): Promise<string[]> {
  const names = module.requires?.artifacts ?? [];
  const present = await Promise.all(
    names.map(async (name) => (await artifacts.get(name)) !== undefined),
  );
  return names.filter((_, index) => !present[index]);
}
