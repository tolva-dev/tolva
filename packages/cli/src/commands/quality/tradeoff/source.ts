import type { CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { revisionPolicy } from '../../../runtime/config/policy.ts';
import { defaultBranchRef, repositoryRoot } from '../../operate/repository-root.ts';

/** Where the repository the trade-off reads is checked out, its slug, and its config. */
export interface TradeoffSource {
  repo: string | null;
  root: string;
  ctx: CommandContext;
}

export type SourceLocator = (
  ctx: CommandContext,
  repo: string | undefined,
) => Promise<TradeoffSource>;

/**
 * The working directory with its own config; with `--repo`, the daemon's clone of it with its
 * default branch's config, or the working directory when it is that repository.
 */
export async function locateSource(
  ctx: CommandContext,
  repo: string | undefined,
): Promise<TradeoffSource> {
  const located = await repositoryRoot(ctx, repo).catch((error: unknown) => {
    if (repo !== undefined) throw error;
    return undefined;
  });
  if (!located && repo !== undefined)
    throw new CliError(`no checkout of ${repo} here or in the daemon's clones`);
  if (!located || located.root === ctx.cwd)
    return { repo: located?.repo ?? null, root: ctx.cwd, ctx };
  const here = { ...ctx, cwd: located.root };
  return { ...located, ctx: await revisionPolicy(here, await defaultBranchRef(located.root)) };
}
