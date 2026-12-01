import type { AgentMode, IntentKind, JsonSchema } from './agent-contract.ts';

/** A kind of work, such as a bug fix or a feature slice; exactly one recipe names it. */
export interface WorkType {
  id: string;
  summary: string;
}

/**
 * What one agent task is: the mode the runner gives it, the schema of its report's `result`, the
 * kind layer of its system prompt, and the intents its reports may propose.
 */
export interface TaskKind {
  id: string;
  mode: AgentMode;
  result: JsonSchema;
  /** The kind layer of the system prompt; empty while the caller's prompt function supplies it. */
  prompt: string;
  intents: readonly IntentKind[];
}

/** The ordered steps that do one or more work types, each an agent task or a deterministic step. */
export interface Recipe {
  id: string;
  summary: string;
  workTypes: readonly string[];
  steps: readonly RecipeStep[];
}

export type RecipeStep = AgentStep | DeterministicStep;

/** One agent task of the recipe; the caller binds its prompt, context, and checks. */
export interface AgentStep extends StepBase {
  type: 'agent';
  taskKind: string;
}

/** Code that decides, such as a gate comparing test runs at the base and at the head. */
export interface DeterministicStep extends StepBase {
  type: 'deterministic';
  run(context: StepContext): Promise<StepResult>;
}

export interface StepBase {
  id: string;
  summary: string;
  /** Runs only when every condition holds; skipped otherwise. */
  when?: readonly StepCondition[];
  /** Whether a failure stops the recipe; true when omitted. */
  gate?: boolean;
  /** What a passing step must leave behind, or it fails. */
  evidence?: EvidenceRequirement;
}

/** Holds when the named earlier step ended in one of these statuses. */
export interface StepCondition {
  step: string;
  status: readonly StepStatus[];
}

export type StepStatus = 'passed' | 'failed' | 'skipped';

export interface EvidenceRequirement {
  kind: string;
  summary: string;
}

/** What a step showed, such as the failing test it wrote, for later steps and the run log. */
export interface Evidence {
  kind: string;
  detail: string;
  paths: readonly string[];
}

export interface StepResult {
  status: 'passed' | 'failed';
  detail?: string | undefined;
  evidence?: readonly Evidence[];
}

/** How a step ended, as later steps and the outcome see it. */
export interface StepRecord {
  step: string;
  status: StepStatus;
  detail?: string | undefined;
  evidence: readonly Evidence[];
}

/** What the runner hands a deterministic step: earlier steps, and probes of the work's worktree. */
export interface StepContext {
  steps: readonly StepRecord[];
  /** Files the work changed against the base, relative to the repository root. */
  changed(): Promise<string[]>;
  isTest(path: string): boolean;
  /** The repository's tests at the base, with `overlay` copied from the work over it, or at the head. */
  tests(at: 'base' | 'head', overlay?: readonly string[]): Promise<TestRun>;
}

/** A test run; `ran` is false when the repository configures no test command. */
export interface TestRun {
  ran: boolean;
  ok: boolean;
  output: string;
}
