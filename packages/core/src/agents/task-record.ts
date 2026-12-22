import { createHash } from 'node:crypto';
import {
  agentKindNames,
  agentStatuses,
  promptLayerNames,
  type PromptLayerName,
  type AgentCall as PluginCall,
  type AgentTask,
} from '@tolva/plugin';
import { z } from 'zod';

const text = z.object({ digest: z.string(), size: z.int().nonnegative() });

/** A task as the run log keeps it: everything but the prompt and attachment text, which become digests. */
export const agentTaskRecord = z.object({
  id: z.string(),
  kind: z.enum(agentKindNames),
  mode: z.enum(['judgment', 'edit']),
  repository: z.string(),
  head: z.string(),
  base: z.string().optional(),
  goal: z.string(),
  instructions: text,
  files: z.array(z.object({ path: z.string(), why: z.string() })),
  attachments: z.array(text.extend({ name: z.string() })),
  constraints: z.array(z.string()),
  /** Directories outside the worktree the agent could read; absent when none. */
  readDirs: z.array(z.string()).optional(),
  budget: z.object({ timeoutMs: z.number().optional(), maxCostUsd: z.number().optional() }),
  rounds: z.int().positive(),
  session: z.string().optional(),
  /** Each non-empty layer of the system prompt; absent in records from before layered prompts. */
  layers: z.array(text.extend({ name: z.enum(promptLayerNames) })).optional(),
});

/** One layer of a task's system prompt, as the prompt builder assembled it. */
export interface PromptLayer {
  name: PromptLayerName;
  text: string;
}

/** How a call ended: the report's status, or `failed` for a runner failure. */
export const agentCallOutcomes = [...agentStatuses, 'failed'] as const;

/** One agent call as the run log keeps it: the task, how it ended, and the checks that followed. */
export const agentCall = z.object({
  task: agentTaskRecord,
  outcome: z.enum(agentCallOutcomes),
  reason: z.string().optional(),
  /** The checks after an edit reply; `not-run` for blocked and declined. */
  checks: z.enum(['passed', 'failed', 'refused', 'not-run']).optional(),
});

export type AgentTaskRecord = z.infer<typeof agentTaskRecord>;
export type AgentCallOutcome = (typeof agentCallOutcomes)[number];
export type AgentCall = z.infer<typeof agentCall>;

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/** The schema and the published `AgentCall` describe the same record. */
export const agentCallMatches: Same<AgentCall, PluginCall> = true;

/**
 * Pure: the record of a task, its prompt, attachments, and prompt layers reduced to digest and size.
 */
export function taskRecord(task: AgentTask, layers: readonly PromptLayer[] = []): AgentTaskRecord {
  const { context } = task;
  return {
    id: task.id,
    kind: task.kind,
    mode: task.mode,
    repository: context.repository,
    head: context.head,
    ...(context.base !== undefined && { base: context.base }),
    goal: task.goal,
    instructions: digestOf(task.instructions),
    files: context.files,
    attachments: context.attachments.map(({ name, text }) => ({ name, ...digestOf(text) })),
    constraints: task.constraints,
    ...(task.readDirs?.length && { readDirs: task.readDirs }),
    budget: task.budget,
    rounds: task.rounds,
    ...(task.session !== undefined && { session: task.session }),
    ...(layers.length > 0 && {
      layers: layers.map(({ name, text }) => ({ name, ...digestOf(text) })),
    }),
  };
}

function digestOf(value: string) {
  return {
    digest: createHash('sha256').update(value).digest('hex').slice(0, 16),
    size: value.length,
  };
}
