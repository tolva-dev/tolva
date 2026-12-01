import { runProcess, type Agent } from '@tolva/agents';
import type { AgentRunner, Plugin } from '@tolva/plugin';
import { claudeAgent, claudeEnvPrefixes } from './claude.ts';

const claude: AgentRunner<Agent> = {
  id: 'claude',
  command: 'claude',
  envPrefixes: claudeEnvPrefixes,
  create: (env, options) => claudeAgent(runProcess, env, options?.model),
};

export const claudePlugin: Plugin = { name: '@tolva/plugin-agents-claude', agents: [claude] };

export default claudePlugin;
