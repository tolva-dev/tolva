import { defaultPromoteAfter, type Effect, type FeatureFile } from '@tolva/core';
import { slugOf, type Forge } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { openDefaultRunLog, type RunLogOpener } from '../../../runtime/history/run-log.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { featureBase, openFeaturePull, type FeatureBase } from '../pull.ts';
import { promotedFeature, promotionStep, type PromotionInputs } from './plan.ts';
import { renderPromotions, type Promotion, type PromotionsResult } from './render.ts';

export type { PromotionsResult } from './render.ts';

/** The most `claim/result` events one run reads. */
const eventLimit = 20_000;

export function featurePromoteCommand(
  forgeFor: ForgeFactory = originForge,
  openLog: RunLogOpener = openDefaultRunLog,
) {
  const command: Command<PromotionsResult> = {
    name: 'feature:promote',
    aliases: [],
    scope: 'forge',
    summary: 'Propose goal features whose claims keep passing as invariant, one pull request each',
    options: {},
    run: async (context) => promote(context, await forgeFor(context.cwd, context.env), openLog),
    render: renderPromotions,
  };
  return command;
}

async function promote(ctx: CommandContext, tolva: Forge, openLog: RunLogOpener) {
  const base = await featureBase(ctx, tolva);
  const after = base.ctx.config.repo?.features?.promoteAfter ?? defaultPromoteAfter;
  const goals = base.features.filter((feature) => feature.status === 'goal');
  const done =
    goals.length === 0 ? [] : await eachGoal(base, goals, await inputsOf(base, openLog, after));
  const features = done.map(({ promotion }) => promotion);
  const result = { base: base.base, promoteAfter: after, features };
  return { result, effects: done.flatMap(({ effects }) => effects), exitCode: exitCodes.ok };
}

type Done = { promotion: Promotion; effects: Effect[] };

/** One feature at a time, so each pull request is opened after the one before it. */
async function eachGoal(base: FeatureBase, goals: readonly FeatureFile[], inputs: PromotionInputs) {
  return goals.reduce<Promise<Done[]>>(
    async (pending, feature) => [...(await pending), await promoteOne(base, feature, inputs)],
    Promise.resolve([]),
  );
}

async function promoteOne(
  base: FeatureBase,
  feature: FeatureFile,
  inputs: PromotionInputs,
): Promise<Done> {
  const step = promotionStep(feature, inputs);
  const id = feature.id;
  if (step.kind === 'open')
    return { promotion: { id, outcome: 'open', pull: step.pull }, effects: [] };
  if (step.kind === 'waiting')
    return { promotion: { id, outcome: 'waiting', reason: step.reason }, effects: [] };
  const pull = promotedFeature(feature, inputs.after);
  const { pullRequest, reason, effects } = await openFeaturePull(base, pull, 'feature:promote');
  if (reason) return { promotion: { id, outcome: 'deferred', reason }, effects };
  if (!pullRequest) return { promotion: { id, outcome: 'planned' }, effects };
  return { promotion: { id, outcome: 'opened', pull: pullRequest.number }, effects };
}

async function inputsOf(base: FeatureBase, openLog: RunLogOpener, after: number) {
  const view = base.access.view;
  const [open, closed] = await Promise.all([view.openPullRequests(), view.closedPullRequests()]);
  const repo = slugOf(view.repo);
  const log = openLog(base.ctx.env, base.ctx.home);
  try {
    const events = log.query({
      repo,
      kind: 'claim/result',
      subject: 'repository',
      limit: eventLimit,
    });
    return { events, open, closed, after };
  } finally {
    log.close();
  }
}
