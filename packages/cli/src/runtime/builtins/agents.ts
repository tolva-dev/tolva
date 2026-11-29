import { claudeAgent, codexAgent, runProcess, type Agent, type RunProcess } from '@tolva/agents';
import type { AgentRunner, Plugin } from '@tolva/core';

export const agentsPlugin: Plugin = {
  name: '@tolva/agents',
  agents: [runner('claude', claudeAgent), runner('codex', codexAgent)],
};

function runner(
  id: string,
  agent: (run: RunProcess, env: Record<string, string>) => Agent,
): AgentRunner<Agent> {
  return { id, command: id, create: (env) => agent(runProcess, env) };
}
