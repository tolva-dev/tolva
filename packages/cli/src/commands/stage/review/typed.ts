import { testFiles, type DiffFile, type Origin } from '@tolva/core';
import type { ForgeView, PullRequestDetails } from '@tolva/forge';
import { taskAgent, type AgentChoice, type AgentsFor } from '@tolva/runtime/agents.ts';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import type { RecipeSettings } from '@tolva/runtime/recipes/settings.ts';
import type { Registry } from '@tolva/runtime/registry.ts';
import { selectionChange } from '@tolva/ci/commands/stage/verify/selection-change.ts';
import {
  classifyPull,
  type PullTyped,
} from '@tolva/ci/commands/stage/verify/work-type/classify.ts';
import { pullProfile } from '@tolva/ci/commands/stage/verify/work-type/profile.ts';
import { updateReaders } from '@tolva/runtime/dependencies/readers.ts';
import type { ReviewKind } from './review-task.ts';

/** The pull request under review, at the revisions its diff spans. */
export interface ReviewedPull {
  ctx: CommandContext;
  forge: ForgeView;
  registry: Registry;
  pull: PullRequestDetails;
  origin: Origin;
  revisions: { base: string; head: string };
  files: readonly DiffFile[];
  agentsFor: AgentsFor;
}

/**
 * The pull request's work type, classified as Verify classifies it; a `classify-work` call is made
 * only when the review itself calls a model.
 */
export async function typeReview(reviewed: ReviewedPull): Promise<PullTyped | undefined> {
  const { ctx, forge, registry, pull, origin, revisions, files } = reviewed;
  const agentsFor = callsModel(ctx, origin) ? reviewed.agentsFor : undefined;
  const diff = {
    files,
    revisions: { root: ctx.cwd, ...revisions },
    readers: updateReaders(registry),
  };
  const change = await selectionChange(origin, pull, diff);
  const profile = pullProfile(pull, change, files, testFiles(registry.ecosystems));
  return classifyPull({ ctx, forge, registry, pull, head: revisions.head, profile, agentsFor });
}

/** Pure: whether the review calls a model: its own reviewer, or a refuter of external reviews. */
export function callsModel(ctx: Pick<CommandContext, 'config'>, origin: Origin): boolean {
  const review = ctx.config.repo?.review;
  const reviewers = review?.code ?? ['tolva'];
  return origin === 'dependency' || reviewers.includes('tolva') || review?.refuteExternal === true;
}

/** Pure: the review panel: the members of the `review` kind's panel, else the `refute` kind's. */
export function panelOf(settings: RecipeSettings | undefined): AgentChoice[] | undefined {
  const panels = [settings?.attempts.review, settings?.attempts.refute].flatMap((each) =>
    each?.strategy === 'panel' ? [each.members] : [],
  );
  return panels[0];
}

/** The picker with the reviewer and refuter the work type names for the review's kinds. */
export function typedAgents(
  agentsFor: AgentsFor,
  settings: RecipeSettings | undefined,
  kind: ReviewKind,
): AgentsFor {
  if (!settings) return agentsFor;
  return (ctx) => {
    const picked = agentsFor(ctx);
    const refuter = settings.agents.refute && picked.chosen?.(settings.agents.refute);
    return {
      ...picked,
      reviewer: taskAgent(picked, settings.agents[kind]),
      refuter: refuter ?? picked.refuter,
    };
  };
}
