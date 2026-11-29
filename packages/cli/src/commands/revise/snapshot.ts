import type { Observed } from '@tolva/core';
import type { Forge, PullRequestDetails } from '@tolva/forge';
import type { CommandContext } from '../../command.ts';
import { heldBy } from '../../hold.ts';
import { originOf } from '../verify/origin.ts';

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
  const [pull, held] = await Promise.all([forge.pullRequest(number), heldBy(forge)]);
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
    pushable: (settings.push ?? defaultPush).includes(originOf(pull)) && sameRepository,
    revisedThisHead: marked(pull.body) || comments.some(marked),
    attempts: comments.filter((comment) => comment.includes('<!-- tolva:revise ')).length,
    attemptLimit: settings.attempts ?? defaultAttempts,
    failing: checks.some(
      (check) => check.name !== 'tolva/review' && check.conclusion === 'failure',
    ),
    configured: Boolean(settings.fix?.length || settings.test),
    ...(held && { held }),
  };
}
