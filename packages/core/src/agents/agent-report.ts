import { agentStatuses, blockerKinds, summaryLimit, type AgentKind } from '@tolva/plugin';
import { z } from 'zod';
import { agentResults } from './agent-results.ts';

/** The fields the model writes for a kind: the schema runners constrain their output to. */
export function agentReply<K extends AgentKind>(kind: K) {
  return z.object({ ...replyFields, result: agentResults[kind] });
}

/** A whole report for a kind: the model's reply plus the task echo and the runner's `run`. */
export function agentReport<K extends AgentKind>(kind: K) {
  return agentReply(kind).extend({
    schema: z.literal('tolva.agent-report/v1'),
    task: z.object({ id: z.string(), kind: z.literal(kind) }),
    run: agentRun,
  });
}

export const intent = z.union([
  z.object({ kind: z.literal('comment'), body: z.string() }),
  z.object({ kind: z.literal('suppress'), fingerprint: z.string(), reason: z.string() }),
  z.object({ kind: z.literal('decision'), question: z.string(), options: z.array(z.string()) }),
  z.object({ kind: z.literal('followup'), title: z.string(), body: z.string() }),
]);

/** What a call used: tokens (cache reads and writes are part of the input) and cost. */
export const agentUsage = z.object({
  inputTokens: z.int().nonnegative(),
  outputTokens: z.int().nonnegative(),
  cacheReadTokens: z.int().nonnegative().optional(),
  cacheWriteTokens: z.int().nonnegative().optional(),
  costUsd: z.number().nonnegative().optional(),
});

/** How a call is billed, the plan when known, and the plan's rate-limit windows after the call. */
export const agentBilling = z.object({
  mode: z.enum(['subscription', 'metered']),
  plan: z.string().optional(),
  windows: z
    .array(
      z.object({
        name: z.string(),
        usedPercent: z.number().min(0),
        resetsAt: z.string().optional(),
        windowMinutes: z.number().positive().optional(),
      }),
    )
    .optional(),
});

export const agentRun = z.object({
  agent: z.string(),
  model: z.string().optional(),
  session: z.string().optional(),
  rounds: z.int().nonnegative(),
  durationMs: z.number().nonnegative(),
  usage: agentUsage,
  billing: agentBilling.optional(),
});

const pathWhy = z.object({ path: z.string(), why: z.string() });

const replyFields = {
  status: z.enum(agentStatuses),
  summary: z.string().max(summaryLimit),
  changes: z.array(pathWhy),
  blockers: z.array(z.object({ kind: z.enum(blockerKinds), detail: z.string() })),
  intents: z.array(intent),
};
