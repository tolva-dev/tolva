import type { PullRequestDetails } from '@tolva/forge';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { CliError } from '@tolva/runtime/cli/errors.ts';
import { git } from '@tolva/runtime/git/git.ts';
import { fetchRevisions } from '@tolva/ci/commands/stage/verify/gather.ts';

/** Where the cases are drafted: the default branch, or a pull request's head and its diff. */
export interface DraftSource {
  head: string;
  pull?: number;
  diff: string;
}

/** The pull request `--pr <n>` names, or undefined without it. */
export function pullOption(ctx: CommandContext): number | undefined {
  const value = ctx.values.pr;
  if (value === undefined) return undefined;
  const pull = Number(value);
  if (!Number.isInteger(pull) || pull <= 0)
    throw new CliError('--pr must be a pull request number');
  return pull;
}

/** The default branch commit, or the head of the pull request and its change. */
export async function draftedFrom(
  ctx: CommandContext,
  defaultHead: string,
  details: PullRequestDetails | undefined,
): Promise<DraftSource> {
  if (details === undefined) return { head: defaultHead, diff: '' };
  const { number, baseRef, headSha } = details;
  const { head, base } = await fetchRevisions(ctx.cwd, number, { baseRef, headSha }, ctx.env);
  const diff = await git(ctx.cwd, ['diff', '--no-color', base, head]);
  return { head, pull: number, diff };
}
