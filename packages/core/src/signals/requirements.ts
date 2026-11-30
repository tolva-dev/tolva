import type { ArtifactSource } from '../contracts/artifacts.ts';
import type { Module } from '../contracts/module.ts';
import type { ToolSource } from '../contracts/plugin.ts';

/** Why a module cannot run here: a missing CI artifact or tool, or undefined when it can. */
export async function missingRequirement(
  module: Module,
  artifacts: ArtifactSource,
  tools: ToolSource,
): Promise<string | undefined> {
  const missing = await missingArtifacts(module, artifacts);
  if (missing.length > 0) return `missing artifact ${missing.join(', ')}`;
  const reasons = await Promise.all((module.requires?.tools ?? []).map((t) => tools.missing(t)));
  return reasons.find((reason) => reason !== undefined);
}

async function missingArtifacts(module: Module, artifacts: ArtifactSource): Promise<string[]> {
  const names = module.requires?.artifacts ?? [];
  const present = await Promise.all(
    names.map(async (name) => (await artifacts.get(name)) !== undefined),
  );
  return names.filter((_, index) => !present[index]);
}
