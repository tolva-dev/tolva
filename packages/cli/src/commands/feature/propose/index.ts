import type { Effect } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { featureBase, featureId, openFeaturePull } from '../pull.ts';
import { renderFeaturePull, type FeaturePullResult } from '../pull-result.ts';
import { proposeBranch, proposedFeature } from './plan.ts';

export function featureProposeCommand(forgeFor: ForgeFactory = originForge) {
  const command: Command<FeaturePullResult> = {
    name: 'feature:propose',
    aliases: [],
    scope: 'forge',
    summary: 'Propose a feature or new claims for one as a pull request the owner merges',
    options: { claim: { type: 'string', multiple: true }, title: { type: 'string' } },
    run: async (context) => propose(context, await forgeFor(context.cwd, context.env)),
    render: renderFeaturePull,
  };
  return command;
}

async function propose(ctx: CommandContext, tolva: Forge) {
  const id = featureId(ctx.positionals[0]);
  const claims = claimsOf(ctx.values.claim);
  const title = typeof ctx.values.title === 'string' ? ctx.values.title : undefined;
  const branch = proposeBranch(id);
  const base = await featureBase(ctx, tolva);
  const open = await base.access.view.findOpenPullRequest(branch);
  const result = {
    id,
    branch,
    base: base.base,
    status: 'goal' as const,
    claims,
    alreadyOpen: false,
  };
  if (open) return done({ ...result, alreadyOpen: true, pullRequest: open });
  const existing = base.features.find((feature) => feature.id === id);
  const planned = proposedFeature({ id, claims, title }, existing);
  if (!planned) throw new CliError(`${id} already has every claim given; nothing to propose`);
  const opened = await openFeaturePull(base, planned.pull, 'feature:propose');
  const { pullRequest, reason, effects } = opened;
  const proposed = { ...result, status: planned.status, claims: planned.claims };
  return done(
    { ...proposed, ...(pullRequest && { pullRequest }), ...(reason && { reason }) },
    effects,
  );
}

function claimsOf(value: unknown): string[] {
  const claims = (Array.isArray(value) ? value : []).map(String).map((c) => c.trim());
  if (claims.some((claim) => claim === '') || claims.length === 0)
    throw new CliError('give each claim with --claim "<what the product does>"');
  return claims;
}

function done(result: FeaturePullResult, effects: Effect[] = []) {
  const exitCode = result.reason ? exitCodes.waiting : exitCodes.ok;
  return { result, effects, exitCode };
}
