import type { Classification, WorkProfile } from '@tolva/core';
import { slugOf, type ForgeView, type PullRequestDetails } from '@tolva/forge';
import type { AgentsFor } from '../../../../runtime/agents.ts';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import {
  classifyWork,
  doableTypes,
  typeSettings,
  type Doable,
} from '../../../../runtime/recipes/classify.ts';
import { configuresTypes, type RecipeSettings } from '../../../../runtime/recipes/settings.ts';
import type { Registry } from '../../../../runtime/registry.ts';
import { judgePullType } from './judge.ts';
import { overrideOnPull } from './override.ts';
import { plannedOf, recordOnce } from './record.ts';

/** A pull request's work type, why, the recipe that does the type, and its configured settings. */
export interface PullTyped {
  classification: Classification;
  recipe: string;
  settings: RecipeSettings;
}

export interface PullTypeInput {
  ctx: CommandContext;
  forge: ForgeView;
  registry: Pick<Registry, 'workTypes' | 'recipes'>;
  pull: Pick<PullRequestDetails, 'number' | 'title' | 'body'>;
  head: string;
  profile: WorkProfile;
  /** The owner's agents for a `classify-work` call; none in CI. */
  agentsFor?: AgentsFor | undefined;
}

/**
 * Classifies a pull request, deterministic first: a `/tolva type` answer on it, the work types'
 * rules over its profile, the type of the planned issue a Build pull request implements, a
 * bounded `classify-work` call for a person's free text (only when a `recipes` config could use
 * the type), then `feature-slice` for Build's own.
 * Recorded as `work/classified` on the pull request once per head; undefined when nothing typed it.
 */
export async function classifyPull(input: PullTypeInput): Promise<PullTyped | undefined> {
  const { ctx, profile } = input;
  const doable = doableTypes(input.registry, () => true);
  const known = doable.map(({ workType }) => workType.id);
  const classification = await classifyWork(doable, {
    profile,
    override: await overrideOnPull(input.forge, input.pull.number, known, ctx.events.record),
    planned: plannedOf(ctx.events.query, slugOf(input.forge.repo), input.pull, profile.origin),
    fallback: profile.origin === 'build' ? 'feature-slice' : '',
    judge: configuresTypes(ctx.config)
      ? (candidates) => judgePullType(textOf(input), candidates)
      : undefined,
  });
  const chosen = doable.find(({ workType }) => workType.id === classification.workType);
  return chosen && typed(input, classification, chosen);
}

function typed(input: PullTypeInput, classification: Classification, chosen: Doable): PullTyped {
  recordOnce(input, classification, chosen.recipe.id);
  const settings = typeSettings(input.ctx, chosen.workType);
  return { classification, recipe: chosen.recipe.id, settings };
}

function textOf({ ctx, forge, pull, head, profile, agentsFor }: PullTypeInput) {
  const text = profile.text ?? { title: pull.title, body: pull.body };
  return { ctx, repo: slugOf(forge.repo), number: pull.number, head, text, agentsFor };
}
