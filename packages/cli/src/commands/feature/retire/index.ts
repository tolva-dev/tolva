import { casesPath, type Effect, type FeatureFile } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { featureViews } from '../views.ts';
import { featureBase, featureId, openFeaturePull, type FeatureBase } from '../pull.ts';
import { renderFeaturePull, type FeaturePullResult } from '../pull-result.ts';
import { retireBranch, retiredFeature, type RetiredEvidence } from './plan.ts';

export function featureRetireCommand(forgeFor: ForgeFactory = originForge) {
  const command: Command<FeaturePullResult> = {
    name: 'feature:retire',
    aliases: [],
    scope: 'forge',
    summary: 'Retire a feature as a pull request that lists the evidence going with it',
    options: { reason: { type: 'string' } },
    run: async (context) => retire(context, await forgeFor(context.cwd, context.env)),
    render: renderFeaturePull,
  };
  return command;
}

async function retire(ctx: CommandContext, tolva: Forge) {
  const id = featureId(ctx.positionals[0]);
  const reason = typeof ctx.values.reason === 'string' ? ctx.values.reason.trim() : undefined;
  const base = await featureBase(ctx, tolva);
  const feature = retirable(base.features, id);
  const branch = retireBranch(id);
  const result = { id, branch, base: base.base, status: 'retired' as const, alreadyOpen: false };
  const done = (more: Partial<FeaturePullResult>, effects: Effect[] = []) =>
    outcome({ ...result, claims: feature.claims, ...more }, effects);
  const open = await base.access.view.findOpenPullRequest(branch);
  if (open) return done({ alreadyOpen: true, pullRequest: open });
  const pull = retiredFeature(feature, await evidenceOf(base, feature), reason || undefined);
  const { effects, pullRequest, reason: why } = await openFeaturePull(base, pull, 'feature:retire');
  return done({ ...(pullRequest && { pullRequest }), ...(why && { reason: why }) }, effects);
}

function retirable(features: readonly FeatureFile[], id: string): FeatureFile {
  const feature = features.find((each) => each.id === id);
  if (!feature) throw new CliError(`no feature "${id}" on the default branch`);
  if (feature.status === 'retired') throw new CliError(`${id} is retired already`);
  return feature;
}

async function evidenceOf({ ctx, head }: FeatureBase, feature: FeatureFile) {
  const fs = await gitFileSystem(ctx.cwd, head);
  const views = await featureViews(ctx, fs);
  const cases = casesPath(feature.path);
  const tests = views.find((view) => view.id === feature.id)?.evidence ?? [];
  const evidence: RetiredEvidence = { tests, cases: (await fs.read(cases)) ? cases : undefined };
  return evidence;
}

function outcome(result: FeaturePullResult, effects: Effect[]) {
  return { result, effects, exitCode: result.reason ? exitCodes.waiting : exitCodes.ok };
}
