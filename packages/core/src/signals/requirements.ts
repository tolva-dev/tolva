import type { ArtifactSource } from '../contracts/artifacts.ts';
import type { Module, ModuleRequirements } from '../contracts/module.ts';
import type { Ecosystem, ToolRequirement, ToolSource } from '../contracts/plugin.ts';
import type { RepoFacts } from '../facts/facts.ts';

/** A module or one of its providers: whatever declares `requires`. */
interface Requiring {
  requires?: ModuleRequirements;
}

/**
 * Why a module or provider cannot run here: an opt-in the module's config does not give, a missing
 * CI artifact or tool, or undefined when it can.
 */
export async function missingRequirement(
  module: Module,
  owner: Requiring,
  sources: { artifacts: ArtifactSource; tools: ToolSource },
  config?: unknown,
): Promise<string | undefined> {
  if (!optedIn(owner, config)) return optInReason(module, owner);
  const missing = await missingArtifacts(owner, sources.artifacts);
  if (missing.length > 0) return `missing artifact ${missing.join(', ')}`;
  const tools = owner.requires?.tools ?? [];
  const reasons = await Promise.all(tools.map((tool) => sources.tools.missing(tool)));
  return reasons.find((reason) => reason !== undefined) ?? missingRegistries(owner, sources.tools);
}

/** Why a module or provider that reads registry release metadata cannot here, if it does. */
function missingRegistries(owner: Requiring, tools: ToolSource): string | undefined {
  if (!owner.requires?.registries || tools.releases) return undefined;
  return tools.releasesOff ?? 'no registry release lookups here';
}

/** Whether the module's config section gives the opt-in a module or provider requires, if any. */
export function optedIn(owner: Requiring, config: unknown): boolean {
  const key = owner.requires?.optIn;
  return key === undefined || (config as Record<string, unknown> | undefined)?.[key] === true;
}

/** Where a module would run: the facts, the ecosystems, and the module's config section. */
export interface ModuleSite {
  facts: RepoFacts;
  ecosystems: readonly Ecosystem[];
  config: unknown;
}

/** The tools a module would run here: its own and those of its applicable providers, as opted in. */
export function moduleTools(module: Module, here: ModuleSite): ToolRequirement[] {
  if (!optedIn(module, here.config)) return [];
  return [module, ...runnableProviders(module, here)].flatMap(toolsOf);
}

/** The tools of each provider the module would run here, one list per provider, as opted in. */
export function providerTools(module: Module, here: ModuleSite): ToolRequirement[][] {
  if (!optedIn(module, here.config)) return [];
  return runnableProviders(module, here).map(toolsOf);
}

/**
 * The tools of `moduleTools` the module runs without: one only some of its providers need, so
 * the module still runs its other providers when the tool is missing.
 */
export function optionalTools(module: Module, here: ModuleSite): ToolRequirement[] {
  const providers = runnableProviders(module, here);
  const needs = (owner: Requiring, tool: ToolRequirement) =>
    toolsOf(owner).some((each) => each.name === tool.name);
  return moduleTools(module, here).filter(
    (tool) => !needs(module, tool) && providers.some((provider) => !needs(provider, tool)),
  );
}

function runnableProviders(module: Module, { facts, ecosystems, config }: ModuleSite) {
  return module.providers.filter(
    (provider) => (provider.appliesTo?.(facts, ecosystems) ?? true) && optedIn(provider, config),
  );
}

function toolsOf(owner: Requiring): ToolRequirement[] {
  return owner.requires?.tools ?? [];
}

function optInReason(module: Module, owner: Requiring): string {
  return `opt-in: set modules.${module.id}.${owner.requires?.optIn}: true to run it`;
}

async function missingArtifacts(owner: Requiring, artifacts: ArtifactSource): Promise<string[]> {
  const names = owner.requires?.artifacts ?? [];
  const present = await Promise.all(
    names.map(async (name) => (await artifacts.get(name)) !== undefined),
  );
  return names.filter((_, index) => !present[index]);
}
