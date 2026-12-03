import type { CommandContext } from '../../../runtime/cli/command.ts';
import type { Config } from '../../../runtime/config/config.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import type { Registry } from '../../../runtime/registry.ts';
import type { Check } from './index.ts';

type Known = Pick<Registry, 'workTypes' | 'taskKinds'>;

/** A warning per `recipes` entry that names a work type or task kind no plugin registers. */
export async function checkRecipes(context: CommandContext): Promise<Check[]> {
  const registry = await loadRegistry(context).catch(() => undefined);
  return registry ? recipeWarnings(context.config, registry) : [];
}

/** Pure: the warnings for both configs against the registered work types and task kinds. */
export function recipeWarnings(config: Config, known: Known): Check[] {
  return [
    ...layerWarnings('repository config', config.repo?.recipes, known),
    ...layerWarnings('owner config', config.owner?.recipes, known),
  ];
}

type Layer = Record<string, { agents?: object | undefined; attempts?: object | undefined }>;

function layerWarnings(layer: string, recipes: Layer | undefined, known: Known): Check[] {
  return Object.entries(recipes ?? {}).flatMap(([type, settings]) => {
    if (!known.workTypes.some(({ id }) => id === type))
      return [warning(`${layer}: recipes.${type} names an unknown work type`, known.workTypes)];
    const kinds = [...Object.keys(settings.agents ?? {}), ...Object.keys(settings.attempts ?? {})];
    return [...new Set(kinds)]
      .filter((kind) => !known.taskKinds.some(({ id }) => id === kind))
      .map((kind) => warning(`${layer}: recipes.${type} names an unknown task kind ${kind}`));
  });
}

function warning(detail: string, workTypes?: Known['workTypes']): Check {
  const fix = workTypes
    ? `Use one of: ${workTypes.map(({ id }) => id).join(', ')}`
    : 'Use a registered task kind, or add the plugin that registers it';
  return { id: 'recipes', status: 'warning', detail, fix };
}
