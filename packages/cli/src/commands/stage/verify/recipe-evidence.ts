import type { EventReader } from '@tolva/core';
import type { RecipeEvidence } from './report/input.ts';

const tolvaOrigins: readonly string[] = ['build', 'improve'];

/**
 * The recipe evidence tolva recorded on the pull request when it opened it, from the run log;
 * undefined for pull requests tolva did not open, or opened without a recorded recipe.
 */
export function recipeEvidenceOf(
  events: EventReader,
  { repo, number, origin }: { repo: string; number: number; origin: string },
): RecipeEvidence | undefined {
  if (!tolvaOrigins.includes(origin)) return undefined;
  const [event] = events({ repo, kind: 'recipe/result', subject: `pull/${number}`, limit: 1 });
  if (event?.kind !== 'recipe/result' || !event.version) return undefined;
  return { result: event.payload, commit: event.version };
}
