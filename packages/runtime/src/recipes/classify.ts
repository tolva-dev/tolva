import {
  matchRules,
  type Classification,
  type Recipe,
  type WorkProfile,
  type WorkType,
} from '@tolva/core';
import type { Config } from '../config/config.ts';
import type { Registry } from '../registry.ts';
import { recipeSettings, type RecipeSettings } from './settings.ts';
import { recipeFor } from './select.ts';

/** A work type a caller can do: it has exactly one recipe, and the caller can bind its steps. */
export interface Doable {
  workType: WorkType;
  recipe: Recipe;
}

/** What classifying one work takes; only `judge` may call a model, and only when nothing else did. */
export interface ClassifyInput {
  profile: WorkProfile;
  /** A person's `/tolva type` answer, with who gave it. */
  override?: { workType: string; by: string } | undefined;
  /** The type the work's plan gave it. */
  planned?: string | undefined;
  /** The type when nothing classifies the work: the caller's existing behavior. */
  fallback: string;
  /** A bounded judgment call among the candidates, for free text no rule typed. */
  judge?: ((candidates: readonly WorkType[]) => Promise<JudgedType | undefined>) | undefined;
}

export interface JudgedType {
  workType: string;
  reason: string;
}

/** The work types of the registry the caller can do, each with its one recipe. */
export function doableTypes(
  registry: Pick<Registry, 'workTypes' | 'recipes'>,
  canRun: (recipe: Recipe) => boolean,
): Doable[] {
  return registry.workTypes.flatMap((workType) => {
    const recipe = recipeOrNone(registry, workType.id);
    return recipe && canRun(recipe) ? [{ workType, recipe }] : [];
  });
}

/**
 * A work's type, deterministic first: a person's answer, then the highest-priority rules, then
 * the plan's type, then a judgment call when the work is free text, then the fallback. A type the
 * caller cannot do is passed over.
 */
export async function classifyWork(
  doable: readonly Doable[],
  input: ClassifyInput,
): Promise<Classification> {
  const types = doable.map(({ workType }) => workType);
  const can = (id: string | undefined): id is string => types.some((type) => type.id === id);
  const { override, planned } = input;
  if (can(override?.workType))
    return { workType: override.workType, source: 'override', reason: `@${override.by} answered` };
  const match = matchRules(types, input.profile);
  if (match.kind === 'matched')
    return { workType: match.workType, source: 'rule', reason: `rule ${match.rule}` };
  if (can(planned)) return { workType: planned, source: 'plan', reason: 'its plan typed it' };
  const candidates =
    match.kind === 'ambiguous' ? types.filter(({ id }) => match.workTypes.includes(id)) : types;
  return (await judged(candidates, input)) ?? fallbackOf(input);
}

async function judged(
  candidates: readonly WorkType[],
  { profile, judge }: ClassifyInput,
): Promise<Classification | undefined> {
  if (!profile.text || !judge || candidates.length < 2) return undefined;
  const answer = await judge(candidates);
  if (!answer || !candidates.some(({ id }) => id === answer.workType)) return undefined;
  return { workType: answer.workType, source: 'judgment', reason: answer.reason };
}

function fallbackOf({ fallback }: ClassifyInput): Classification {
  return { workType: fallback, source: 'default', reason: 'nothing else classified it' };
}

function recipeOrNone(registry: Pick<Registry, 'workTypes' | 'recipes'>, workType: string) {
  try {
    return recipeFor(registry, workType);
  } catch {
    return undefined;
  }
}

/**
 * The recipe settings of a classified work type, its guidance the work type's own (from its
 * plugin) followed by what the repository and owner configs add.
 */
export function typeSettings(ctx: { config: Config }, workType: WorkType): RecipeSettings {
  const settings = recipeSettings(ctx, workType.id);
  const sections = [workType.guidance?.trim(), settings.guidance].filter(Boolean);
  return sections.length === 0 ? settings : { ...settings, guidance: sections.join('\n\n') };
}
