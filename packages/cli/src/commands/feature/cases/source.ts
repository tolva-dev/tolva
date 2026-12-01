import type { ForgeView } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { git } from '../../../runtime/git/git.ts';
import { fetchRevisions } from '../../stage/verify/gather.ts';

/** Where the cases are drafted: the default branch, or a pull request's head and its diff. */
export interface DraftSource {
  head: string;
  pull?: number;
  diff: string;
}

/** The default branch commit, or with `--pr <n>` the head of that pull request and its change. */
export async function draftedFrom(
  ctx: CommandContext,
  forge: ForgeView,
  defaultHead: string,
): Promise<DraftSource> {
  const value = ctx.values.pr;
  if (value === undefined) return { head: defaultHead, diff: '' };
  const pull = Number(value);
  if (!Number.isInteger(pull) || pull <= 0)
    throw new CliError('--pr must be a pull request number');
  const details = await forge.pullRequest(pull);
  const { head, base } = await fetchRevisions(ctx.cwd, pull, details.baseRef, details.headSha);
  const diff = await git(ctx.cwd, ['diff', '--no-color', base, head]);
  return { head, pull, diff };
}
