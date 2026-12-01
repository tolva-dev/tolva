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
  /** The agent a choice names, while its runner is known and on the PATH. */
  chosen?(choice: AgentChoice): Agent | undefined;
}

/** A runner id from `agents.order` and a model, as a recipe names them for a task kind. */
export interface AgentChoice {
  agent?: string | undefined;
  model?: string | undefined;
}

/** The agent a task kind's choice names, else the picked reviewer, as without a choice. */
export function taskAgent(picked: PickedAgents, choice?: AgentChoice): Agent {
  return (choice && picked.chosen?.(choice)) ?? picked.reviewer;
}

/**
 * The first two registered agents in `agents.order` whose command is on the PATH, or one for both;
 * their environments drop the credential variables the registered forges declare, and they carry
 * the base branch's and the owner's guidance into every task (`agentGuidance`).
 */
export function pickAgents(
  ctx: AgentContext,
  runners: readonly AgentRunner<Agent>[],
  forges: readonly Pick<ForgeProvider, 'credentialEnvPrefixes'>[] = [],
): PickedAgents {
  const available = availableRunners(ctx, runners);
  const [reviewer, refuter = reviewer] = available;
  if (!reviewer || !refuter) {
    const names = knownRunners(ctx, runners)
      .map((runner) => runner.id)
      .join(', ');
    throw new CliError(`agents needed; none of these is on the PATH: ${names}`);
  }
  const extra = ctx.config.owner?.agents?.env;
  const denied = forges.flatMap((forge) => forge.credentialEnvPrefixes ?? []);
  const create = (runner: AgentRunner<Agent>, model?: string) => {
    const env = agentEnv(ctx.env, extra, runner.envPrefixes, denied);
    const agent = model ? runner.create(env, { model }) : runner.create(env);
    return guidedAgent(agent, agentGuidance(ctx));
  };
  const chosen = (choice: AgentChoice) => {
    const runner = choice.agent ? available.find(({ id }) => id === choice.agent) : reviewer;
    return runner && (choice.agent || choice.model) ? create(runner, choice.model) : undefined;
  };
  return { reviewer: create(reviewer), refuter: create(refuter), chosen };
}

/** The guidance read from the base branch with the config, and the owner config's. */
export function agentGuidance({ config }: AgentContext): AgentGuidance {
  const { knowledge, kinds } = config.repoGuidance ?? {};
  return { knowledge, kinds, owner: config.owner?.agents?.guidance };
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
