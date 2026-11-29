import { agentKindNames, type AgentKind, type AgentSchemas, type JsonSchema } from '@tolva/plugin';
import { z } from 'zod';
import { agentReply, agentReport } from './agent-report.ts';
import { agentTask } from './agent-task.ts';

/** The JSON Schema a runner constrains the model's output to for a kind. */
export function agentReplySchema(kind: AgentKind): JsonSchema {
  return z.toJSONSchema(agentReply(kind));
}

/** The JSON Schema of a whole report for a kind, runner fields included. */
export function agentReportSchema(kind: AgentKind): JsonSchema {
  return z.toJSONSchema(agentReport(kind));
}

export function agentTaskSchema(): JsonSchema {
  return z.toJSONSchema(agentTask);
}

/** Every schema of the contract, as `@tolva/plugin` ships them. */
export function agentSchemas(): AgentSchemas {
  return {
    task: agentTaskSchema(),
    reply: byKind(agentReplySchema),
    report: byKind(agentReportSchema),
  };
}

function byKind(schema: (kind: AgentKind) => JsonSchema): Record<AgentKind, JsonSchema> {
  return Object.fromEntries(agentKindNames.map((kind) => [kind, schema(kind)])) as Record<
    AgentKind,
    JsonSchema
  >;
}
