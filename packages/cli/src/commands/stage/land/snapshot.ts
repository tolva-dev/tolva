import {
  areasOf,
  decideLand,
  updateTypeOf,
  type LandRule,
  type Observed,
  type UpdateBot,
} from '@tolva/core';
import type { Forge, Gate, PullRequestDetails } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { heldBy } from '../../../runtime/stage/hold.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { originOf } from '../verify/origin.ts';

/** Facts about one pull request that Land decides on; policy comes from the base branch. */
export interface LandSnapshot extends Observed {
  pull: PullRequestDetails;
  verified: boolean;
  /** Why Land must wait despite verification: a decision or an unfinished or failed review. */
  waiting?: { state: 'deciding' | 'pending' | 'blocked'; reason: string };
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
  const [pull, held, { bots }] = await Promise.all([
    forge.pullRequest(number),
    heldBy(forge),
    loadRegistry(ctx),
  ]);
  const checks = await forge.checks(pull.headSha);
  const verified = checks.some((c) => c.name === 'tolva/verify' && c.conclusion === 'success');
  const waiting = waitingOn(checks);
  const facts = await factsOf(pull, forge, ctx.config.repo?.areas, bots);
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
    ...(waiting && { waiting }),
    ...(held && { held }),
  };
}

async function factsOf(
  pull: PullRequestDetails,
  forge: Forge,
  areas: Record<string, string[]> | undefined,
  bots: readonly UpdateBot[],
) {
  const changed = areas ? await forge.changedFiles(pull.number) : [];
  return {
    origin: originOf(pull, bots),
    update: updateTypeOf(pull.title),
    author: pull.author,
    labels: pull.labels,
    areas: areas ? areasOf(changed, areas) : [],
  };
}

const decision = 'needs a decision';

/** The shared verdicts on the head as Land reads them: a decision or a review that has not passed. */
function waitingOn(checks: Gate[]): LandSnapshot['waiting'] {
  const status = (name: string) => checks.find((check) => check.name === name);
  const decided = ['tolva/verify', 'tolva/review'].find((name) =>
    status(name)?.description?.includes(decision),
  );
  if (decided) return { state: 'deciding', reason: `${decided} needs a decision from a person` };
  const review = status('tolva/review');
  if (review?.conclusion === 'failure')
    return { state: 'blocked', reason: 'tolva/review failed on this head' };
  if (review?.conclusion === 'pending')
    return { state: 'pending', reason: 'tolva/review is still running' };
  return undefined;
}
