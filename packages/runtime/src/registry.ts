import {
  builtInTopics,
  pluginCategories,
  type AgentRunner,
  type Asker,
  type CiProvider,
  type Ecosystem,
  type EventKindSpec,
  type ExternalReviewer,
  type ForgeProvider,
  type Module,
  type Notifier,
  type Plugin,
  type Producer,
  type PluginCategory,
  type ReleaseRegistry,
  type Recipe,
  type TaskKind,
  type WorkType,
  type ReportFormat,
  type Topic,
  type UpdateBot,
  withModuleRules,
} from '@tolva/core';
import { CliError } from './cli/errors.ts';

/** Every registered entry by category, in load order: built-ins, owner plugins, repository plugins. */
export interface Registry {
  modules: Module[];
  forges: ForgeProvider[];
  ci: CiProvider[];
  agents: AgentRunner[];
  reviewers: ExternalReviewer[];
  bots: UpdateBot[];
  ecosystems: Ecosystem[];
  reports: ReportFormat[];
  notifiers: Notifier[];
  events: EventKindSpec[];
  topics: Topic[];
  asks: Asker[];
  releaseRegistries: ReleaseRegistry[];
  workTypes: WorkType[];
  taskKinds: TaskKind[];
  recipes: Recipe[];
  producers: Producer[];
}

/**
 * Merges plugins in the order given, with the ecosystems' module rules joined to their modules; one
 * id twice in a category is an error naming both plugins.
 */
export function registryOf(plugins: readonly Plugin[]): Registry {
  pluginCategories.forEach((category) => assertUnique(plugins, category));
  plugins.forEach(assertOwnTopics);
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

/** An asker asks a topic its own plugin registers, or a built-in one. */
function assertOwnTopics(plugin: Plugin): void {
  const own = new Set([...builtInTopics, ...(plugin.topics ?? [])].map((topic) => topic.id));
  const stray = (plugin.asks ?? []).find((asker) => !own.has(asker.topic));
  if (!stray) return;
  throw new CliError(
    `${plugin.name} asker ${stray.id} asks the topic ${stray.topic}, which neither ${plugin.name} nor tolva registers`,
  );
}
