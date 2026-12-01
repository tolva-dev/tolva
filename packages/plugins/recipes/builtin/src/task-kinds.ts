import { agentKindNames, agentKinds, agentSchemas, type TaskKind } from '@tolva/plugin';

/**
 * Every kind of the agent contract as a task kind: its mode, its reply schema, and its intents. The
 * prompt layer stays empty while the stages' prompt functions write the instructions (#316).
 */
export const taskKinds: TaskKind[] = agentKindNames.map((kind) => ({
  id: kind,
  mode: agentKinds[kind].mode,
  result: agentSchemas.reply[kind],
  prompt: '',
  intents: agentKinds[kind].intents,
}));
