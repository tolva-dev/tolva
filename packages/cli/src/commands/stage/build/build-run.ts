import type { Agent } from '@tolva/agents';
import { slugOf, type Forge } from '@tolva/forge';
import { taskAgent, type AgentChoice, type AgentsFor } from '@tolva/runtime/agents.ts';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { CliError } from '@tolva/runtime/cli/errors.ts';
import { baseCommit } from '@tolva/runtime/git/fetch.ts';
import { loadRegistry } from '@tolva/runtime/plugins.ts';
import { writeAccess } from '@tolva/runtime/writer/access.ts';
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
  const head = lazy(() => baseCommit(ctx.cwd, base, ctx.env));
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
