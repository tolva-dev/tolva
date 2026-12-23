import type { LandRule, Observed } from '@tolva/core';
import type { ForgeView, PullRequestDetails } from '@tolva/forge';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { heldBy } from '@tolva/runtime/stage/hold.ts';
import { loadRegistry } from '@tolva/runtime/plugins.ts';
import {
  isVerified,
  isVerifying,
  landDecision,
  waitingOn,
  type LandRules,
  type Waiting,
} from './gates.ts';
import { readOwned, type OwnedDecision } from './owned.ts';
import { readRejection, type Rejection } from './rejection.ts';
import { aheadInTrain } from './train.ts';

/** Facts about one pull request that Land decides on; policy comes from the base branch. */
export interface LandSnapshot extends Observed {
  pull: PullRequestDetails;
  verified: boolean;
  /** Whether verification of the head is still running, as after an update. */
  verifying: boolean;
  /** Why Land must wait despite verification: a decision or an unfinished or failed review. */
  waiting?: Waiting;
  /** `tolva/verify` rejected tolva's own change on the head: Land closes it. */
  rejection?: Rejection;
  /** tolva's own change waits for a decision: Land settles it by the `owned` policy. */
  owned?: OwnedDecision;
  allowed: boolean;
  rule: number | null;
  /** Who sent the pull request, as Verify names it. */
  origin?: string;
  repairable: boolean;
  /** The pull request ahead of this one in the merge train, when this one would be updated. */
  ahead?: number;
  head: string;
  base: string;
  labels: readonly string[];
}

export async function readLand(
  ctx: CommandContext,
  forge: ForgeView,
  number: number,
): Promise<LandSnapshot> {
  const [pull, held, { bots }] = await Promise.all([
    forge.pullRequest(number),
    heldBy(forge),
    loadRegistry(ctx),
  ]);
  const checks = await forge.checks(pull.headSha);
  const verified = isVerified(checks);
  const waiting = waitingOn(checks);
  const rules = [...(ctx.config.repo?.land ?? []), ...(ctx.config.owner?.land ?? [])] as LandRule[];
  const land: LandRules = { rules, areas: ctx.config.repo?.areas, bots };
  const decision = await landDecision(pull, forge, land);
  const allowed = decision.action === 'merge';
  const train = { land, policy: ctx.config.repo?.scheduler ?? {}, now: new Date() };
  const updating = allowed && verified && !waiting && !pull.draft && pull.mergeability === 'behind';
  const ahead = updating ? await aheadInTrain(forge, pull, train) : undefined;
  const rejection = await readRejection(ctx, forge, pull, checks, decision.origin);
  const owned = rejection
    ? undefined
    : await readOwned(ctx, forge, pull, { checks, origin: decision.origin });
  return {
    pull,
    verified,
    verifying: isVerifying(checks),
    allowed,
    rule: decision.rule,
    origin: decision.origin,
    repairable: decision.origin === 'dependency',
    head: pull.headSha,
    base: pull.baseSha,
    labels: pull.labels,
    ...(waiting && { waiting }),
    ...(rejection && { rejection }),
    ...(owned && { owned }),
    ...(ahead !== undefined && { ahead }),
    ...(held && { held }),
  };
}
