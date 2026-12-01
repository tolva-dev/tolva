import type { Agent } from '@tolva/agents';
import { slugOf, type Forge } from '@tolva/forge';
import { taskAgent, type AgentChoice, type AgentsFor } from '../../../runtime/agents.ts';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { git } from '../../../runtime/git/git.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import { readModel } from './context.ts';
import type { IdeaRun } from './idea.ts';
import { lazy, once } from './lazy.ts';

/**
 * What every step of one `stage:build` run shares: the forge and writer, the default branch, and
 * its head, model, and agents, each read or made once on first use.
 */
export async function buildRun(
  ctx: CommandContext,
  tolva: Forge,
  agentsFor: AgentsFor,
): Promise<IdeaRun & { base: string }> {
  const { view: forge, writer } = writeAccess(ctx, { tolva });
  const base = await forge.defaultBranch();
  const head = lazy(async () => {
    await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
    return (await git(ctx.cwd, ['rev-parse', `origin/${base}`])).trim();
  });
  const picked = once(() => agentsFor(ctx));
  const agent = (choice?: AgentChoice): Agent => taskAgent(picked(), choice);
  const model = lazy(async () => readModel(ctx.cwd, await head()));
  const registry = lazy(() => loadRegistry(ctx));
  return { ctx, forge, writer, repo: slugOf(forge.repo), agent, head, model, registry, base };
}

/** The idea number the command names, or undefined when it names none. */
export function ideaArgument(ctx: CommandContext): number | undefined {
  const [first] = ctx.positionals;
  if (first === undefined) return undefined;
  const number = Number(first.replace(/^#/, ''));
  if (!Number.isInteger(number) || number <= 0) throw new CliError(`not an issue number: ${first}`);
  return number;
}
