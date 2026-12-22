import type { AgentKind, AgentReport, AgentStatus, PromptLayerName } from './agent-contract.ts';

/** What a reviewer reports on a head: the findings left after refutation, and how it ran. */
export interface ReviewOutcome {
  status: 'ran' | 'error' | 'skipped';
  summary?: string;
  risk?: RiskAssessment;
  reviewer: string;
  /** The reviewer's name for people, as `CodeRabbit`; the report shows `reviewer` without it. */
  reviewerName?: string;
  refuter: string;
  findings: ModelFinding[];
  /** Findings a panel of refuters split on: they ask a person instead of blocking. */
  disputed?: ModelFinding[];
  refuted: number;
  unverified?: number;
  usage?: ReviewUsage;
  /** Each finding the refuter checked, when it checked another reviewer's findings. */
  checked?: CheckedFinding[];
  upstream?: UpstreamSummary[];
  /** The dependency reviewer's own reading of the upstream changes. */
  upstreamReview?: { changes: string; touchesUsage: boolean };
  /** Every agent report behind this outcome: the review itself, then each refutation. */
  reports?: AgentReport[];
  /** Every agent call behind this outcome, for the run log's `agent/task` events. */
  calls?: AgentCall[];
  error?: string;
  reason?: string;
}

/** One finding of a reviewer on a line of the change. */
export interface ModelFinding {
  path: string;
  line?: number;
  severity: 'low' | 'medium' | 'high';
  title: string;
  reasoning: string;
  reproduction?: string;
  /** The exact replacement for `line`, posted as a suggestion. */
  suggestion?: string;
}

/** What a refuter said about one finding of another reviewer. */
export interface CheckedFinding {
  finding: ModelFinding;
  verdict: 'confirmed' | 'refuted' | 'unverified';
  reason?: string;
}

/** A dependency update as the dependency review saw it upstream. */
export interface UpstreamSummary {
  name: string;
  ecosystem: string;
  from: string;
  to: string;
  notes: string[];
  /** Places in this repository that reference the dependency. */
  references: number;
  diffLines: number;
}

export interface RiskAssessment {
  level: 'low' | 'medium' | 'high';
  riskiest: { path: string; why: string }[];
}

export interface ReviewUsage {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  costUsd: number;
}

/** One agent call as the run log keeps it: the task, how it ended, and the checks that followed. */
export interface AgentCall {
  task: AgentTaskRecord;
  outcome: AgentCallOutcome;
  reason?: string | undefined;
  /** The checks after an edit reply; `not-run` for blocked and declined. */
  checks?: 'passed' | 'failed' | 'refused' | 'not-run' | undefined;
}

/** How a call ended: the report's status, or `failed` for a runner failure. */
export type AgentCallOutcome = AgentStatus | 'failed';

/** A task as the run log keeps it: everything but the prompt and attachment text, as digests. */
export interface AgentTaskRecord {
  id: string;
  kind: AgentKind;
  mode: 'judgment' | 'edit';
  repository: string;
  head: string;
  base?: string | undefined;
  goal: string;
  instructions: TextDigest;
  files: { path: string; why: string }[];
  attachments: (TextDigest & { name: string })[];
  constraints: string[];
  /** Directories outside the worktree the agent could read; absent when none. */
  readDirs?: string[] | undefined;
  budget: { timeoutMs?: number | undefined; maxCostUsd?: number | undefined };
  rounds: number;
  session?: string | undefined;
  /** Each non-empty layer of the system prompt, so outcomes compare per prompt version. */
  layers?: (TextDigest & { name: PromptLayerName })[] | undefined;
}

/** A text the run log keeps only as its digest and size. */
export interface TextDigest {
  digest: string;
  size: number;
}
