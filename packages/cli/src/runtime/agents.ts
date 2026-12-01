import { agentEnv, guidedAgent, type Agent, type AgentGuidance } from '@tolva/agents';
import type { AgentRunner, ForgeProvider } from '@tolva/core';
import type { CommandContext } from './cli/command.ts';
import { CliError } from './cli/errors.ts';

export type AgentContext = Pick<CommandContext, 'config' | 'env' | 'system'>;
export type AgentPicker = typeof pickAgents;
/** A picker bound to the loaded registry's runners. */
export type AgentsFor = (ctx: AgentContext) => PickedAgents;
export interface PickedAgents {
  reviewer: Agent;
  refuter: Agent;
  /** Every available agent in order, reviewer first: the members a panel can draw from. */
  panel?: Agent[];
}

/**
 * The first two registered agents in `agents.order` whose command is on the PATH, or one for both,
 * and every available one as the panel;
 * their environments drop the credential variables the registered forges declare, and they carry
 * the base branch's and the owner's guidance into every task (`agentGuidance`).
 */
export function pickAgents(
  ctx: AgentContext,
  runners: readonly AgentRunner<Agent>[],
  forges: readonly Pick<ForgeProvider, 'credentialEnvPrefixes'>[] = [],
): PickedAgents {
  const available = availableRunners(ctx, runners);
  if (available.length === 0) {
    const names = knownRunners(ctx, runners)
      .map((runner) => runner.id)
      .join(', ');
    throw new CliError(`agents needed; none of these is on the PATH: ${names}`);
  }
  const extra = ctx.config.owner?.agents?.env;
  const denied = forges.flatMap((forge) => forge.credentialEnvPrefixes ?? []);
  const create = (runner: AgentRunner<Agent>) =>
    guidedAgent(
      runner.create(agentEnv(ctx.env, extra, runner.envPrefixes, denied)),
      agentGuidance(ctx),
    );
  const panel = available.map(create);
  const [reviewer, refuter = reviewer] = panel as [Agent, ...Agent[]];
  return { reviewer, refuter, panel };
}

/** The guidance read from the base branch with the config, and the owner config's. */
export function agentGuidance({ config }: AgentContext): AgentGuidance {
  return { ...config.repoGuidance, owner: config.owner?.agents?.guidance };
}

/** The ids of the runners `pickAgents` uses, reviewer first; empty when none is on the PATH. */
export function pickedRunnerIds(
  ctx: AgentContext,
  runners: readonly AgentRunner<Agent>[],
): string[] {
  return availableRunners(ctx, runners)
    .slice(0, 2)
    .map((runner) => runner.id);
}

function availableRunners(ctx: AgentContext, runners: readonly AgentRunner<Agent>[]) {
  return knownRunners(ctx, runners).filter((runner) => ctx.system.commandExists(runner.command));
}

function knownRunners(ctx: AgentContext, runners: readonly AgentRunner<Agent>[]) {
  const { order = runners.map((runner) => runner.id) } = ctx.config.owner?.agents ?? {};
  return order.flatMap((id) => runners.filter((runner) => runner.id === id));
}

/** Binds a picker to the runners of the registry loaded for the context. */
export function boundAgents(
  agentsFor: AgentPicker,
  runners: readonly AgentRunner<Agent>[],
  forges: readonly Pick<ForgeProvider, 'credentialEnvPrefixes'>[] = [],
): AgentsFor {
  return (ctx) => agentsFor(ctx, runners, forges);
}
