import type { AgentKind, AgentReply, AgentReport, AgentResults, AgentTask } from '@tolva/plugin';
import type { z } from 'zod';
import type { agentReply, agentReport } from './agent-report.ts';
import type { agentResults } from './agent-results.ts';
import type { agentTask } from './agent-task.ts';

/** Compile-time proof that the agent contract's zod schemas describe exactly the plugin types. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

type Results = { [K in AgentKind]: z.infer<(typeof agentResults)[K]> };
type Replies = { [K in AgentKind]: z.infer<ReturnType<typeof agentReply<K>>> };
type Reports = { [K in AgentKind]: z.infer<ReturnType<typeof agentReport<K>>> };

export const agentContractMatches: [
  Same<z.infer<typeof agentTask>, AgentTask>,
  Same<Results, AgentResults>,
  Same<Replies, { [K in AgentKind]: AgentReply<K> }>,
  Same<Reports, { [K in AgentKind]: AgentReport<K> }>,
] = [true, true, true, true];
