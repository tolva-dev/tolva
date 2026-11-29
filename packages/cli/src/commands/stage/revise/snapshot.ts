import type { Observed, RebaseRequest } from '@tolva/core';
import type { Forge, PullRequestDetails } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { heldBy } from '../../../runtime/stage/hold.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { originOf } from '../verify/origin.ts';
import { rebaseRequest } from './repairs.ts';

export const reviseMarker = (head: string) => `<!-- tolva:revise ${head} -->`;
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
  attempts: number;
  attemptLimit: number;
  failing: boolean;
  configured: boolean;
}

export async function readRevise(
  ctx: CommandContext,
  forge: Forge,
  number: number,
): Promise<ReviseSnapshot> {
  const settings = ctx.config.repo?.revise ?? {};
  const [pull, held, { bots }] = await Promise.all([
    forge.pullRequest(number),
    heldBy(forge),
    loadRegistry(ctx),
  ]);
  const rebase = rebaseRequest(pull, bots);
  const [comments, checks] = await Promise.all([
    forge.comments(number),
    forge.checks(pull.headSha),
  ]);
  const sameRepository = pull.headRepo === `${forge.repo.owner}/${forge.repo.name}`;
  const marked = (text: string) => text.includes(reviseMarker(pull.headSha));
  return {
    pull,
    head: pull.headSha,
    base: pull.baseSha,
    labels: pull.labels,
    pushable: (settings.push ?? defaultPush).includes(originOf(pull, bots)) && sameRepository,
    revisedThisHead: marked(pull.body) || comments.some(marked),
    attempts: comments.filter((comment) => comment.includes('<!-- tolva:revise ')).length,
    attemptLimit: settings.attempts ?? defaultAttempts,
    failing: checks.some(
      (check) => check.name !== 'tolva/review' && check.conclusion === 'failure',
    ),
    configured: Boolean(settings.fix?.length || settings.test),
    ...(rebase && { rebase }),
    ...(held && { held }),
  };
}
