import { reviseBlockedMarker, reviseMarker, type Observed, type RebaseRequest } from '@tolva/core';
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
  const marked = (text: string) => text.includes(reviseMarker(pull.headSha));
  const origin = originOf(pull, bots, forge.repo);
  return {
    pull,
    head: pull.headSha,
    base: pull.baseSha,
    labels: pull.labels,
    pushable: mayPush(settings, origin, pull, forge.repo),
    revisedThisHead: marked(pull.body) || comments.some(marked),
    blockedThisHead: comments.some((comment) =>
      comment.includes(reviseBlockedMarker(pull.headSha)),
    ),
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
