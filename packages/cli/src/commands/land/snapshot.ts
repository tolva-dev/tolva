import { areasOf, decideLand, updateTypeOf, type LandRule, type Observed } from '@tolva/core';
import type { Forge, PullRequestDetails } from '@tolva/forge';
import type { CommandContext } from '../../command.ts';
import { heldBy } from '../../hold.ts';
import { originOf } from '../verify/origin.ts';

/** Facts about one pull request that Land decides on; policy comes from the base branch. */
export interface LandSnapshot extends Observed {
  pull: PullRequestDetails;
  verified: boolean;
  allowed: boolean;
  rule: number | null;
  repairable: boolean;
  head: string;
  base: string;
  labels: readonly string[];
}

export async function readLand(
  ctx: CommandContext,
  forge: Forge,
  number: number,
): Promise<LandSnapshot> {
  const [pull, held] = await Promise.all([forge.pullRequest(number), heldBy(forge)]);
  const checks = await forge.checks(pull.headSha);
  const verified = checks.some((c) => c.name === 'tolva/verify' && c.conclusion === 'success');
  const facts = await factsOf(pull, forge, ctx.config.repo?.areas);
  const rules = [...(ctx.config.repo?.land ?? []), ...(ctx.config.owner?.land ?? [])] as LandRule[];
  const decision = decideLand(rules, facts);
  return {
    pull,
    verified,
    allowed: decision.action === 'merge',
    rule: decision.rule,
    repairable: facts.origin === 'dependency',
    head: pull.headSha,
    base: pull.baseSha,
    labels: pull.labels,
    ...(held && { held }),
  };
}

async function factsOf(
  pull: PullRequestDetails,
  forge: Forge,
  areas: Record<string, string[]> | undefined,
) {
  const changed = areas ? await forge.changedFiles(pull.number) : [];
  return {
    origin: originOf(pull),
    update: updateTypeOf(pull.title),
    author: pull.author,
    labels: pull.labels,
    areas: areas ? areasOf(changed, areas) : [],
  };
}
