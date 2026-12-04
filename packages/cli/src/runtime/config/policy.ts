import type { CommandContext } from '../cli/command.ts';
import { parseRepoConfig } from './config.ts';
import { CliError } from '../cli/errors.ts';
import { fetchOrigin } from '../git/fetch.ts';
import { gitOrUndefined } from '../git/git.ts';
import { guidanceAt } from './guidance.ts';
import { guidancePaths } from './recipes.ts';

const configPath = '.tolva/config.yml';

/**
 * The context with the repository config of the pull request's base branch, so a pull request
 * cannot change the policy it is judged by. The working tree may hold the change itself; outside a
 * git repository there is no base to read, and the working-tree config stands. A failed fetch is
 * thrown: judging by a stale base would be silent.
 */
export async function basePolicy(ctx: CommandContext, baseRef: string): Promise<CommandContext> {
  if (!(await inRepository(ctx.cwd))) return ctx;
  if (await hasOrigin(ctx.cwd)) await fetchOrigin(ctx.cwd, [baseRef], { env: ctx.env ?? {} });
  return policyAt(ctx, `origin/${baseRef}`);
}

/**
 * The context with the default branch's repository config, for commands that write to the forge or
 * propose changes: their opt-ins, rules, and plugins are the merged ones, never a branch's own.
 */
export async function defaultPolicy(
  ctx: CommandContext,
  forge: { defaultBranch(): Promise<string> },
): Promise<CommandContext> {
  return basePolicy(ctx, await forge.defaultBranch());
}

/** The context with the repository config at `revision`, such as the base `check --diff` compares to. */
export async function revisionPolicy(
  ctx: CommandContext,
  revision: string,
): Promise<CommandContext> {
  return (await inRepository(ctx.cwd)) ? policyAt(ctx, revision) : ctx;
}

/**
 * The config, the repository plugins it names, and the agent guidance all come from the commit
 * `revision` names.
 */
async function policyAt(ctx: CommandContext, revision: string): Promise<CommandContext> {
  const commit = await commitOf(ctx.cwd, revision);
  const source = commit
    ? await gitOrUndefined(ctx.cwd, ['show', `${commit}:${configPath}`])
    : undefined;
  const { value, issues } = parseRepoConfig(source, `${revision}:${configPath}`);
  if (issues.length > 0)
    throw new CliError(
      `the base branch config is invalid: ${issues.map((i) => i.message).join('; ')}`,
    );
  const repoGuidance = commit
    ? await guidanceAt(ctx.cwd, commit, guidancePaths(value?.recipes))
    : undefined;
  return { ...ctx, config: { ...ctx.config, repo: value, repoRevision: commit, repoGuidance } };
}

async function commitOf(cwd: string, revision: string): Promise<string | undefined> {
  const commit = await gitOrUndefined(cwd, ['rev-parse', '--verify', `${revision}^{commit}`]);
  return commit?.trim() || undefined;
}

async function hasOrigin(cwd: string): Promise<boolean> {
  return (await gitOrUndefined(cwd, ['remote', 'get-url', 'origin'])) !== undefined;
}

async function inRepository(cwd: string): Promise<boolean> {
  return (await gitOrUndefined(cwd, ['rev-parse', '--git-dir'])) !== undefined;
}
