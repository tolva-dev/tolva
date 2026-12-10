import type { AgentResults } from './agent-results.ts';

/** Every kind of agent call, with its mode and the intents its reports may propose. */
export const agentKinds = {
  review: { mode: 'judgment', intents: ['comment', 'suppress'] },
  'dependency-review': { mode: 'judgment', intents: ['comment', 'suppress'] },
  refute: { mode: 'judgment', intents: [] },
  'draft-model': { mode: 'judgment', intents: [] },
  'fix-signals': { mode: 'edit', intents: ['comment', 'suppress', 'decision', 'followup'] },
  'repair-tests': { mode: 'edit', intents: ['comment', 'decision', 'followup'] },
  'resolve-conflicts': { mode: 'edit', intents: ['comment', 'decision', 'followup'] },
  rank: { mode: 'judgment', intents: [] },
  'triage-idea': { mode: 'judgment', intents: [] },
  'build-round': { mode: 'judgment', intents: [] },
  'draft-claim-cases': { mode: 'judgment', intents: [] },
  'investigate-setup': { mode: 'judgment', intents: [] },
  'judge-case': { mode: 'judgment', intents: [] },
  'plan-spec': { mode: 'judgment', intents: [] },
  'implement-plan': { mode: 'edit', intents: ['comment', 'decision', 'followup'] },
  'reproduce-bug': { mode: 'edit', intents: ['comment', 'decision', 'followup'] },
  'classify-work': { mode: 'judgment', intents: [] },
  'judge-tradeoff': { mode: 'judgment', intents: [] },
  'draft-release-notes': { mode: 'judgment', intents: [] },
} as const satisfies Record<string, { mode: AgentMode; intents: readonly IntentKind[] }>;

export const agentKindNames = Object.keys(agentKinds) as AgentKind[];

export const agentStatuses = ['done', 'partial', 'blocked', 'declined'] as const;
export const blockerKinds = [
  'decision',
  'information',
  'access',
  'environment',
  'scope',
  'capability',
] as const;
export const intentKinds = ['comment', 'suppress', 'decision', 'followup'] as const;
export const summaryLimit = 1200;
/**
 * The layers a task's system prompt is built from, in this order: the contract no addition can
 * change, the kind's instructions, then guidance from the work type, the repository, and the owner.
 */
export const promptLayerNames = ['contract', 'kind', 'work-type', 'repository', 'owner'] as const;

export type AgentKind = keyof typeof agentKinds;
export type AgentMode = 'judgment' | 'edit';
export type AgentStatus = (typeof agentStatuses)[number];
export type BlockerKind = (typeof blockerKinds)[number];
export type IntentKind = (typeof intentKinds)[number];
export type PromptLayerName = (typeof promptLayerNames)[number];

/**
 * Guidance appended to a task's instructions, never able to change the contract: the work type's
 * (from its recipe), the repository's (`.tolva/knowledge.md` and `.tolva/prompts/<kind>.md` on the
 * base branch), and the owner's (owner config `agents.guidance`).
 */
export interface TaskGuidance {
  workType?: string | undefined;
  repository?: string | undefined;
  owner?: string | undefined;
}

/** What tolva asks a runner for (`tolva.agent-task/v1`), built entirely by code. */
export interface AgentTask {
  schema: 'tolva.agent-task/v1';
  id: string;
  kind: AgentKind;
  mode: AgentMode;
  goal: string;
  instructions: string;
  context: {
    repository: string;
    head: string;
    base?: string | undefined;
    files: { path: string; why: string }[];
    attachments: { name: string; text: string }[];
  };
  constraints: string[];
  /** Directories outside the worktree the agent may read, such as the failing CI jobs' logs. */
  readDirs?: string[] | undefined;
  budget: { timeoutMs?: number | undefined; maxCostUsd?: number | undefined };
  rounds: number;
  session?: string | undefined;
  guidance?: TaskGuidance | undefined;
}

/** The fields of a report the model writes, constrained by the JSON Schema for its kind. */
export interface AgentReply<K extends AgentKind = AgentKind> {
  status: AgentStatus;
  summary: string;
  result: AgentResults[K];
  changes: { path: string; why: string }[];
  blockers: { kind: BlockerKind; detail: string }[];
  intents: Intent[];
}

export type Intent =
  | { kind: 'comment'; body: string }
  | { kind: 'suppress'; fingerprint: string; reason: string }
  | { kind: 'decision'; question: string; options: string[] }
  | { kind: 'followup'; title: string; body: string };

/** What a runner returns (`tolva.agent-report/v1`): the model's reply plus what the runner adds. */
export interface AgentReport<K extends AgentKind = AgentKind> extends AgentReply<K> {
  schema: 'tolva.agent-report/v1';
  task: { id: string; kind: K };
  run: AgentRun;
}

/** Added by the runner, never by the model. */
export interface AgentRun {
  agent: string;
  model?: string | undefined;
  session?: string | undefined;
  rounds: number;
  durationMs: number;
  usage: {
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens?: number | undefined;
    cacheWriteTokens?: number | undefined;
    costUsd?: number | undefined;
  };
  billing?: Billing | undefined;
}

/**
 * How a call is paid for: `subscription` for a flat-rate plan the CLI is logged in to, `metered`
 * for an API key or a cloud provider billed per token.
 */
export type BillingMode = 'subscription' | 'metered';

/** One rate-limit window of a plan as the CLI last reported it. */
export interface RateWindow {
  /** `session` (the 5-hour window), `weekly`, or another window the CLI names, such as `weekly-opus`. */
  name: string;
  /** How much of the window is used, 0 to 100. */
  usedPercent: number;
  /** When the window resets, as an ISO time. */
  resetsAt?: string | undefined;
  windowMinutes?: number | undefined;
}

/** The billing mode of a call, the plan when the CLI says, and the plan's windows after it. */
export interface Billing {
  mode: BillingMode;
  plan?: string | undefined;
  windows?: RateWindow[] | undefined;
}

export type JsonSchema = Record<string, unknown>;

/** The JSON Schemas of the contract: the task, the model's reply, and the full report per kind. */
export interface AgentSchemas {
  task: JsonSchema;
  reply: Record<AgentKind, JsonSchema>;
  report: Record<AgentKind, JsonSchema>;
}
