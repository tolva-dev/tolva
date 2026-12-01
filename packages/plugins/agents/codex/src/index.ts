import { runProcess, type Agent } from '@tolva/agents';
import type { AgentRunner, Plugin } from '@tolva/plugin';
import { codexAgent, codexEnvPrefixes } from './codex.ts';

const codex: AgentRunner<Agent> = {
  id: 'codex',
  command: 'codex',
  envPrefixes: codexEnvPrefixes,
  create: (env, options) => codexAgent(runProcess, env, options?.model),
};

export const codexPlugin: Plugin = { name: '@tolva/plugin-agents-codex', agents: [codex] };

export default codexPlugin;
