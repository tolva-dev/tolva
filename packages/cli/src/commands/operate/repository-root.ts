import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { CliError } from '@tolva/runtime/cli/errors.ts';
import { gitOrUndefined } from '@tolva/runtime/git/git.ts';
import { repositoryScope } from '@tolva/runtime/history/measurements.ts';
import { ownerRegistry } from '@tolva/runtime/plugins.ts';
import { cloneRoot } from './daemon/clone.ts';

export interface RepositoryRoot {
  repo: string;
  root: string;
}

type RootContext = Pick<CommandContext, 'env' | 'home' | 'cwd' | 'config'>;

const slug = /^[\w.-]+\/[\w.-]+$/;

/**
 * Where a repository is checked out: the daemon's clone of `repo`, else the working directory when
 * it is that repository (or when no repository is named).
 */
export async function repositoryRoot(
  ctx: RootContext,
  repo: string | undefined,
): Promise<RepositoryRoot | undefined> {
  if (repo !== undefined && (!slug.test(repo) || repo.includes('..')))
    throw new CliError(`--repo must be owner/name: ${repo}`);
  const clone = repo === undefined ? undefined : join(cloneRoot(ctx.env, ctx.home), repo);
  if (repo !== undefined && clone && (await isClone(clone))) return { repo, root: clone };
  const here = (await repositoryScope(ctx.cwd, (await ownerRegistry(ctx)).forges))?.repo;
  return here && (repo === undefined || repo === here) ? { repo: here, root: ctx.cwd } : undefined;
}

/** The default branch as last fetched (`origin/HEAD`), else the checked-out commit. */
export async function defaultBranchRef(root: string): Promise<string> {
  const remote = await gitOrUndefined(root, ['rev-parse', '--verify', '--quiet', 'origin/HEAD']);
  return remote?.trim() ? 'origin/HEAD' : 'HEAD';
}

async function isClone(path: string): Promise<boolean> {
  return stat(join(path, '.git')).then(
    () => true,
    () => false,
  );
}
