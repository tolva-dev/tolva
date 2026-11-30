import type { Agent } from '@tolva/agents';
import {
  pluginCategories,
  type AgentRunner,
  type CiProvider,
  type Ecosystem,
  type EventKindSpec,
  type ExternalReviewer,
  type ForgeProvider,
  type Module,
  type Plugin,
  type PluginCategory,
  type ReportFormat,
  type ReviewOutcome,
  type UpdateBot,
  withModuleRules,
} from '@tolva/core';
import type { Credential, Forge, ForgeView, RepoRef } from '@tolva/forge';
import { CliError } from './cli/errors.ts';

/** Every registered entry by category, in load order: built-ins, owner plugins, repository plugins. */
export interface Registry {
  modules: Module[];
  forges: ForgeProvider<RepoRef, Credential, Forge>[];
  ci: CiProvider[];
  agents: AgentRunner<Agent>[];
  reviewers: ExternalReviewer<ForgeView, ReviewOutcome>[];
  bots: UpdateBot[];
  ecosystems: Ecosystem[];
  reports: ReportFormat[];
  events: EventKindSpec[];
}

/**
 * Merges plugins in the order given, with the ecosystems' module rules joined to their modules; one
 * id twice in a category is an error naming both plugins.
 */
export function registryOf(plugins: readonly Plugin[]): Registry {
  pluginCategories.forEach((category) => assertUnique(plugins, category));
  const merged = pluginCategories.map((category) => [
    category,
    plugins.flatMap((plugin): readonly { id: string }[] => plugin[category] ?? []),
  ]);
  const registry = Object.fromEntries(merged) as Registry;
  return { ...registry, modules: withModuleRules(registry.modules, registry.ecosystems) };
}

/** The entry registered under this id in one category, if any. */
export function entryOf<Category extends PluginCategory>(
  registry: Registry,
  category: Category,
  id: string,
): Registry[Category][number] | undefined {
  const entries: readonly { id: string }[] = registry[category];
  return entries.find((entry) => entry.id === id) as Registry[Category][number] | undefined;
}

function assertUnique(plugins: readonly Plugin[], category: PluginCategory): void {
  const owned = plugins.flatMap((plugin) =>
    (plugin[category] ?? []).map((entry) => ({ id: entry.id, plugin: plugin.name })),
  );
  const clash = owned.find((entry, index) => owned.findIndex((o) => o.id === entry.id) !== index);
  if (!clash) return;
  const first = owned.find((entry) => entry.id === clash.id);
  throw new CliError(
    `two ${category} share the id ${clash.id} (${first?.plugin} and ${clash.plugin}); rename one in its plugin`,
  );
}
