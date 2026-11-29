import type { CommandContext } from '../cli/command.ts';
import { parseRepoConfig } from './config.ts';
import { CliError } from '../cli/errors.ts';
import { git, gitOrUndefined } from '../git/git.ts';

const configPath = '.tolva/config.yml';

/**
 * The context with the repository config of the pull request's base branch, so a pull request
 * cannot change the policy it is judged by. The working tree may hold the change itself; outside a
 * git repository there is no base to read, and the working-tree config stands.
 */
export async function basePolicy(ctx: CommandContext, baseRef: string): Promise<CommandContext> {
  if ((await gitOrUndefined(ctx.cwd, ['rev-parse', '--git-dir'])) === undefined) return ctx;
  await git(ctx.cwd, ['fetch', '--quiet', 'origin', baseRef]).catch(() => undefined);
  const source = await gitOrUndefined(ctx.cwd, ['show', `origin/${baseRef}:${configPath}`]);
  const { value, issues } = parseRepoConfig(source, `origin/${baseRef}:${configPath}`);
  if (issues.length > 0)
    throw new CliError(
      `the base branch config is invalid: ${issues.map((i) => i.message).join('; ')}`,
    );
  return { ...ctx, config: { ...ctx.config, repo: value } };
}
