import { claudeAgent, codexAgent, type Agent, type AgentName } from '@tolva/agents';
import type { System } from '../../../command.ts';
import { CliError } from '../../../errors.ts';

const factories: Record<AgentName, () => Agent> = {
  claude: () => claudeAgent(),
  codex: () => codexAgent(),
};
const defaultOrder: AgentName[] = ['claude', 'codex'];

export function pickAgents(
  order: string[] | undefined,
  system: System,
): { reviewer: Agent; refuter: Agent } {
  const known = (order ?? defaultOrder).filter((name): name is AgentName => name in factories);
  const available = known.filter((name) => system.commandExists(name));
  const [reviewer, refuter = reviewer] = available;
  if (!reviewer || !refuter)
    throw new CliError(`--review needs one of these agents on the PATH: ${known.join(', ')}`);
  return { reviewer: factories[reviewer](), refuter: factories[refuter]() };
}
