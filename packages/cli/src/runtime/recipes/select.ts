import type { Recipe } from '@tolva/core';
import { CliError } from '../cli/errors.ts';
import type { Registry } from '../registry.ts';

/** The registered recipe with this id, for a caller that chooses it explicitly. */
export function recipeOf(registry: Pick<Registry, 'recipes'>, id: string): Recipe {
  const recipe = registry.recipes.find((entry) => entry.id === id);
  if (!recipe) throw new CliError(`no recipe ${id} is registered`);
  return recipe;
}

/** The one registered recipe that does this work type. */
export function recipeFor(
  registry: Pick<Registry, 'recipes' | 'workTypes'>,
  workType: string,
): Recipe {
  if (!registry.workTypes.some((entry) => entry.id === workType))
    throw new CliError(`no work type ${workType} is registered`);
  const [recipe, ...others] = registry.recipes.filter((entry) =>
    entry.workTypes.includes(workType),
  );
  if (!recipe) throw new CliError(`no recipe does the work type ${workType}`);
  if (others.length > 0)
    throw new CliError(
      `the work type ${workType} has two recipes (${recipe.id} and ${others[0]?.id})`,
    );
  return recipe;
}
