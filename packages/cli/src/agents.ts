import {
  agentEnv,
  claudeAgent,
  codexAgent,
  runProcess,
  type Agent,
  type AgentName,
} from '@tolva/agents';
import type { CommandContext } from './command.ts';
import { CliError } from './errors.ts';

export type AgentContext = Pick<CommandContext, 'config' | 'env' | 'system'>;
export type AgentPicker = typeof pickAgents;

export function pickAgents(ctx: AgentContext): { reviewer: Agent; refuter: Agent } {
  const { order = defaultOrder, env: extra } = ctx.config.owner?.agents ?? {};
  const known = order.filter((name): name is AgentName => name in factories);
  const available = known.filter((name) => ctx.system.commandExists(name));
  const [reviewer, refuter = reviewer] = available;
  if (!reviewer || !refuter)
    throw new CliError(`agents needed; none of these is on the PATH: ${known.join(', ')}`);
  const env = agentEnv(ctx.env, extra);
  return { reviewer: factories[reviewer](env), refuter: factories[refuter](env) };
}

const factories: Record<AgentName, (env: Record<string, string>) => Agent> = {
  claude: (env) => claudeAgent(runProcess, env),
  codex: (env) => codexAgent(runProcess, env),
};
const defaultOrder: string[] = ['claude', 'codex'];
