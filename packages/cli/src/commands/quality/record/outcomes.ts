import {
  counterRows,
  outcomeEvents,
  parseImproveMarker,
  type BranchCommit,
  type ClosedPull,
  type UpdateBot,
} from '@tolva/core';
import { slugOf, type ClosedPullRequest, type ForgeView } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { git } from '../../../runtime/git/git.ts';
import { originOf } from '../../stage/verify/origin.ts';

/**
 * Records how the recently closed pull requests ended, and which merged ones a later commit on
 * HEAD (the default branch) or a revert pull request reverted, each once: the trust rates' input.
 */
export async function recordOutcomes(
  ctx: CommandContext,
  forge: ForgeView,
  bots: readonly UpdateBot[],
): Promise<void> {
  const repo = slugOf(forge.repo);
  const pulls = (await forge.closedPullRequests()).map((pull) => closedPull(pull, bots, repo));
  const commits = await commitsSince(ctx.cwd, oldestMerge(pulls));
  const recorded = ctx.events.query({ repo, kind: 'pull/outcome', limit: counterRows });
  outcomeEvents(repo, pulls, commits, recorded).forEach(ctx.events.record);
}

function closedPull(pull: ClosedPullRequest, bots: readonly UpdateBot[], repo: string): ClosedPull {
  const origin = originOf({ ...pull, author: pull.author ?? '' }, bots, repo);
  const rule = origin === 'improve' ? parseImproveMarker(pull.body)?.rule : undefined;
  const { number, merged, closedAt, mergeCommit, reverts } = pull;
  return { number, merged, closedAt, origin, rule, mergeCommit, reverts };
}

function oldestMerge(pulls: readonly ClosedPull[]): string | undefined {
  return pulls
    .filter((pull) => pull.merged && pull.closedAt)
    .map((pull) => pull.closedAt)
    .sort()[0];
}

/** HEAD's commits since the time, each with its full message. */
async function commitsSince(root: string, since: string | undefined): Promise<BranchCommit[]> {
  if (since === undefined) return [];
  const log = await git(root, ['log', `--since=${since}`, '--format=%H%x1f%cI%x1f%B%x1e', 'HEAD']);
  return log
    .split('\x1e')
    .map((entry) => entry.trim().split('\x1f'))
    .flatMap(([sha, at, message]) => (sha && at ? [{ sha, at, message: message ?? '' }] : []));
}
