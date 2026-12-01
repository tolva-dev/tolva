import type { Agent } from '@tolva/agents';
import type { AgentChoice } from '../../../runtime/agents.ts';
import type { Effect, IsTestFile } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import type { Registry } from '../../../runtime/registry.ts';
import type { Writer } from '../../../runtime/writer/writer.ts';
import type { readModel } from './context.ts';
import type { EditRun } from './implement-edit.ts';
import type { PlannedIssue } from './planned-issue.ts';

/** What one run did with one planned issue. */
export interface ImplementRound {
  issue: number;
  idea: number;
  key: string;
  outcome:
    | 'opened'
    | 'planned'
    | 'replan'
    | 'blocked'
    | 'declined'
    | 'rejected'
    | 'refused'
    | 'failed'
    | 'held'
    | 'stale'
    | 'waiting'
    | 'deferred'
    | 'skipped';
  pull?: number;
  url?: string;
  /** The work type the issue was classified as, and the recipe that did it. */
  workType?: string;
  recipe?: string;
  reason?: string;
}

export interface Implementation {
  round: ImplementRound;
  effects: Effect[];
}

/** What the planned issues of a run share: the forge, the default branch, the agent. */
export interface ImplementRun {
  ctx: EditRun['ctx'];
  forge: ForgeView;
  writer: Writer;
  repo: string;
  base: string;
  /** The agent a task kind's recipe choice names, else the picked one. */
  agent(choice?: AgentChoice): Agent;
  head(): Promise<string>;
  model(): Promise<Awaited<ReturnType<typeof readModel>>>;
  isTest(): Promise<IsTestFile>;
  /** The registry loaded for the repository: the work types and recipes classification reads. */
  registry(): Promise<Registry>;
}

/** Pure: the planned issue's numbers and key, as each round names them. */
export function idsOf({ issue, idea, key }: PlannedIssue) {
  return { issue: issue.number, idea, key };
}
