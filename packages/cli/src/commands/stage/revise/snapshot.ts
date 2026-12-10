import {
  reviseAttemptPrefix,
  reviseBlockedMarker,
  reviseMarker,
  type Observed,
  type RebaseRequest,
} from '@tolva/core';
import { fromRepository, type ForgeView, type PullRequestDetails } from '@tolva/forge';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { heldBy } from '@tolva/runtime/stage/hold.ts';
import { loadRegistry } from '@tolva/runtime/plugins.ts';
import { originOf } from '@tolva/ci/commands/stage/verify/origin.ts';
import type { RepairAgent } from './pushed.ts';
import { rebaseRequest } from './repairs.ts';

const defaultPush = ['build', 'improve'];
const defaultAttempts = 3;

/** Facts Revise decides on; settings come from the base branch policy. */
export interface ReviseSnapshot extends Observed {
  pull: PullRequestDetails;
  head: string;
  base: string;
  labels: readonly string[];
  /** tolva may push to this branch: its origin is in revise.push and it lives in this repository. */
  pushable: boolean;
  /** How the update bot that owns the pull request is asked to rebase it, if one can be. */
  rebase?: RebaseRequest;
  revisedThisHead: boolean;
  /** The agent was blocked on this head; a person has to act before Revise tries it again. */
  blockedThisHead: boolean;
  attempts: number;
  attemptLimit: number;
  /** The names of the failed checks on the head, `tolva/review` aside. */
  failing: string[];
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
  const marked = (text: string) => text.includes(reviseMarker(pull.headSha));
  return {
    pull,
    head: pull.headSha,
    base: pull.baseSha,
    labels: pull.labels,
    pushable:
      (settings.push ?? defaultPush).includes(originOf(pull, bots, forge.repo)) &&
      fromRepository(pull, forge.repo),
    revisedThisHead: marked(pull.body) || comments.some(marked),
    blockedThisHead: comments.some((comment) =>
      comment.includes(reviseBlockedMarker(pull.headSha)),
    ),
    attempts: comments.filter((comment) => comment.includes(reviseAttemptPrefix)).length,
    attemptLimit: settings.attempts ?? defaultAttempts,
    failing: checks
      .filter((check) => check.name !== 'tolva/review' && check.conclusion === 'failure')
      .map((check) => check.name),
    configured: Boolean(settings.fix?.length || settings.test),
    agent: repairAgent(ctx, agents, forges) !== undefined,
    ...(rebase && { rebase }),
    ...(held && { held }),
  };
}
