import { decisionsOf, type AskedDecision } from '@tolva/core';
import { gateNote, slugOf, type ForgeView, type Gate, type PullRequestDetails } from '@tolva/forge';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { ownedPolicy, type OwnedPolicy } from '@tolva/runtime/config/owned.ts';
import { priorIntent } from '@tolva/ci/commands/stage/verify/intent/ask.ts';
import { baseDistance } from '../revise/behind.ts';
import { ownOrigins } from '../rejection.ts';

/** What Land settles tolva's own pull request that waits for a decision on. */
export interface OwnedDecision {
  origin: string;
  policy: OwnedPolicy;
  /** How many base commits the head lacks: the decision was asked on an older base. */
  behind: number;
  /** The findings `tolva/verify` asks the decision on, as its status names them. */
  asked: AskedDecision[];
  /** When the decision was asked, as an ISO time, where the forge reports it. */
  since?: string;
  /** Why the `judge-tradeoff` answer Verify recorded for the head says the change is unjustified. */
  unjustified?: string;
}

/** The facts of tolva's own pull request waiting for a decision; undefined for any other. */
export async function readOwned(
  ctx: CommandContext,
  forge: ForgeView,
  pull: PullRequestDetails,
  { checks, origin }: { checks: readonly Gate[]; origin: string },
): Promise<OwnedDecision | undefined> {
  if (!ownOrigins.includes(origin)) return undefined;
  const asking = decidingGate(checks);
  if (!asking) return undefined;
  const policy = ownedPolicy(ctx.config.repo?.owned);
  const verify = checks.find((check) => check.name === 'tolva/verify');
  const unjustified = policy.judge ? judgedNo(ctx, forge, pull) : undefined;
  return {
    origin,
    policy,
    behind: policy.reverify ? await behindOf(ctx, pull) : 0,
    asked: verify ? decisionsOf(gateNote(verify)) : [],
    ...(asking.at && { since: asking.at }),
    ...(unjustified && { unjustified }),
  };
}

/** The verdict status that waits for a person: `tolva/verify` first, then `tolva/review`. */
function decidingGate(checks: readonly Gate[]): Gate | undefined {
  return ['tolva/verify', 'tolva/review']
    .map((name) => checks.find((check) => check.name === name))
    .find((gate): gate is Gate => gate !== undefined && asks(gate));
}

function asks(gate: Gate): boolean {
  return gateNote(gate)?.includes('needs a decision') ?? false;
}

/** A conflict is Revise's; any other head is measured against the base in the clone. */
async function behindOf(ctx: CommandContext, pull: PullRequestDetails): Promise<number> {
  if (pull.mergeability === 'conflict') return 0;
  if (pull.mergeability === 'behind') return 1;
  return (await baseDistance(ctx.cwd, pull, ctx.env)).behind;
}

function judgedNo(ctx: CommandContext, forge: ForgeView, pull: PullRequestDetails) {
  const where = { repo: slugOf(forge.repo), pull: pull.number, head: pull.headSha };
  const intent = priorIntent(ctx.events.query, where);
  return intent?.justified === 'no' ? intent.reason || 'no reason given' : undefined;
}
