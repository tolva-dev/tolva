import type { Observed, RebaseRequest } from '@tolva/core';
import {
  fromRepository,
  type ForgeView,
  type PullRequestDetails,
  type RepoRef,
} from '@tolva/forge';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { heldBy } from '@tolva/runtime/stage/hold.ts';
import { loadRegistry } from '@tolva/runtime/plugins.ts';
import { originOf } from '@tolva/ci/commands/stage/verify/origin.ts';
import type { RepairAgent } from './pushed.ts';
import { rebaseRequest } from './repairs.ts';
import { rejectedBy, repairableFailures, reviseAttempts } from '../rejection.ts';
import { baseDistance, type BaseDistance } from './behind.ts';
import { headMarks, type HeadMarks } from './marks.ts';

const defaultPush = ['build', 'improve'];
const ownOrigins = ['build', 'improve'];
const defaultAttempts = 3;

/** Facts Revise decides on; settings come from the base branch policy. */
export interface ReviseSnapshot extends Observed, HeadMarks {
  pull: PullRequestDetails;
  head: string;
  /** The base branch's current commit, as the clone has it; the forge's where it cannot tell. */
  base: string;
  labels: readonly string[];
  /** tolva may push to this branch: its origin is in revise.push and it lives in this repository. */
  pushable: boolean;
  /** How the update bot that owns the pull request is asked to rebase it, if one can be. */
  rebase?: RebaseRequest;
  /** tolva opened it (Build, Improve) and may push to it. */
  owned: boolean;
  /** How many base commits the head lacks; counted for owned pull requests only. */
  behind: number;
  /** `revise.refreshBehind`: bring the base into a green owned pull request this far behind. */
  refreshBehind?: number;
  attempts: number;
  attemptLimit: number;
  /** The names of the failed checks on the head, `tolva/review` aside. */
  failing: string[];
  /** `tolva/verify` rejected tolva's own change on this head; Land closes it. */
  rejected: boolean;
  /** The failed checks besides tolva's own verdicts, which a rejected head may still repair. */
  repairable: string[];
  /** `revise.fix` or `revise.test` is set. */
  configured: boolean;
  /** An agent can repair the failing checks. */
  agent: boolean;
}

export async function readRevise(
  ctx: CommandContext,
  forge: ForgeView,
  number: number,
  repairAgent: RepairAgent,
): Promise<ReviseSnapshot> {
  const settings = ctx.config.repo?.revise ?? {};
  const [pull, held, { bots, agents, forges }] = await Promise.all([
    forge.pullRequest(number),
    heldBy(forge),
    loadRegistry(ctx),
  ]);
  const rebase = rebaseRequest(pull, bots);
  const [comments, checks] = await Promise.all([
    forge.comments(number, 'pull'),
    forge.checks(pull.headSha),
  ]);
  const origin = originOf(pull, bots, forge.repo);
  const pushable = mayPush(settings, origin, pull, forge.repo);
  const owned = pushable && ownOrigins.includes(origin);
  const { base, behind } = await distanceOf(ctx, pull, owned);
  return {
    pull,
    head: pull.headSha,
    base,
    labels: pull.labels,
    pushable,
    owned,
    behind,
    ...headMarks([pull.body, ...comments], pull.headSha, pushable ? base : undefined),
    ...(settings.refreshBehind && { refreshBehind: settings.refreshBehind }),
    attempts: reviseAttempts(comments),
    attemptLimit: settings.attempts ?? defaultAttempts,
    failing: checks
      .filter((check) => check.name !== 'tolva/review' && check.conclusion === 'failure')
      .map((check) => check.name),
    rejected: rejectedBy(checks, origin) !== undefined,
    repairable: repairableFailures(checks),
    configured: Boolean(settings.fix?.length || settings.test),
    agent: repairAgent(ctx, agents, forges) !== undefined,
    ...(rebase && { rebase }),
    ...(held && { held }),
  };
}

/** Whether Revise may push to the pull request: its origin is in `revise.push`, its branch here. */
export function mayPush(
  settings: { push?: readonly string[] | undefined },
  origin: string,
  pull: PullRequestDetails,
  repo: RepoRef,
): boolean {
  return (settings.push ?? defaultPush).includes(origin) && fromRepository(pull, repo);
}

/** Only tolva's own pull requests are measured against the base: the others are never updated. */
function distanceOf(
  ctx: CommandContext,
  pull: PullRequestDetails,
  owned: boolean,
): Promise<BaseDistance> {
  if (!owned) return Promise.resolve({ base: pull.baseSha, behind: 0 });
  return baseDistance(ctx.cwd, pull, ctx.env);
}
