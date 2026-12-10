import type { AgentKind, AgentReply, AgentReport, AgentResults, AgentTask } from '@tolva/plugin';
import { describe, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import type { agentReply, agentReport } from './agent-report.ts';
import type { agentResults } from './agent-results.ts';
import type { agentTask } from './agent-task.ts';

type Results = { [K in AgentKind]: z.infer<(typeof agentResults)[K]> };
type Replies = { [K in AgentKind]: z.infer<ReturnType<typeof agentReply<K>>> };
type Reports = { [K in AgentKind]: z.infer<ReturnType<typeof agentReport<K>>> };

describe('agent contract', () => {
  it("has zod schemas that describe exactly the plugin's types", () => {
    expectTypeOf<z.infer<typeof agentTask>>().toEqualTypeOf<AgentTask>();
    expectTypeOf<Results>().toEqualTypeOf<AgentResults>();
    expectTypeOf<Replies>().toEqualTypeOf<{ [K in AgentKind]: AgentReply<K> }>();
    expectTypeOf<Reports>().toEqualTypeOf<{ [K in AgentKind]: AgentReport<K> }>();
  });
});
