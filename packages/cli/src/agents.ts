import { agentEnv, type Agent } from '@tolva/agents';
import type { AgentRunner } from '@tolva/core';
import type { CommandContext } from './command.ts';
import { CliError } from './errors.ts';
import { builtins } from './runtime/builtins/index.ts';

export type AgentContext = Pick<CommandContext, 'config' | 'env' | 'system'>;
export type AgentPicker = typeof pickAgents;

/** The first two registered agents in `agents.order` whose command is on the PATH, or one for both. */
export function pickAgents(
  ctx: AgentContext,
  runners: AgentRunner<Agent>[] = builtins.agents,
): { reviewer: Agent; refuter: Agent } {
  const { order = runners.map((runner) => runner.id), env: extra } = ctx.config.owner?.agents ?? {};
  const known = order.flatMap((id) => runners.filter((runner) => runner.id === id));
  const available = known.filter((runner) => ctx.system.commandExists(runner.command));
  const [reviewer, refuter = reviewer] = available;
  if (!reviewer || !refuter) {
    const names = known.map((runner) => runner.id).join(', ');
    throw new CliError(`agents needed; none of these is on the PATH: ${names}`);
  }
  const create = (runner: AgentRunner<Agent>) =>
    runner.create(agentEnv(ctx.env, extra, runner.envPrefixes));
  return { reviewer: create(reviewer), refuter: create(refuter) };
}
