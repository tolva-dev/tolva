import { agentEnv, type Agent } from '@tolva/agents';
import type { AgentRunner } from '@tolva/core';
import type { CommandContext } from './cli/command.ts';
import { CliError } from './cli/errors.ts';
import { builtins } from './builtins/index.ts';

export type AgentContext = Pick<CommandContext, 'config' | 'env' | 'system'>;
export type AgentPicker = typeof pickAgents;

/** The first two registered agents in `agents.order` whose command is on the PATH, or one for both. */
export function pickAgents(
  ctx: AgentContext,
  runners: AgentRunner<Agent>[] = builtins.agents,
): { reviewer: Agent; refuter: Agent } {
  const [reviewer, refuter = reviewer] = availableRunners(ctx, runners);
  if (!reviewer || !refuter) {
    const names = knownRunners(ctx, runners)
      .map((runner) => runner.id)
      .join(', ');
    throw new CliError(`agents needed; none of these is on the PATH: ${names}`);
  }
  const extra = ctx.config.owner?.agents?.env;
  const create = (runner: AgentRunner<Agent>) =>
    runner.create(agentEnv(ctx.env, extra, runner.envPrefixes));
  return { reviewer: create(reviewer), refuter: create(refuter) };
}

/** The ids of the runners `pickAgents` uses, reviewer first; empty when none is on the PATH. */
export function pickedRunnerIds(
  ctx: AgentContext,
  runners: AgentRunner<Agent>[] = builtins.agents,
): string[] {
  return availableRunners(ctx, runners)
    .slice(0, 2)
    .map((runner) => runner.id);
}

function availableRunners(ctx: AgentContext, runners: AgentRunner<Agent>[]) {
  return knownRunners(ctx, runners).filter((runner) => ctx.system.commandExists(runner.command));
}

function knownRunners(ctx: AgentContext, runners: AgentRunner<Agent>[]) {
  const { order = runners.map((runner) => runner.id) } = ctx.config.owner?.agents ?? {};
  return order.flatMap((id) => runners.filter((runner) => runner.id === id));
}
