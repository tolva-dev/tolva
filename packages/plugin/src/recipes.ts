import type { AgentMode, IntentKind, JsonSchema } from './agent-contract.ts';
import type { Benchmark } from './bench.ts';
import type { BenchLimits } from './bench-compare.ts';

export type * from './work-types.ts';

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
  /** The repository's benchmarks at the base or the head; absent when the stage measures none. */
  bench?(at: 'base' | 'head'): Promise<BenchProbe>;
}

/** A test run; `ran` is false when the repository configures no test command. */
export interface TestRun {
  ran: boolean;
  ok: boolean;
  output: string;
}

/**
 * A benchmark run of the repository's bench command (`revise.bench`): the head benchmarks of the
 * `tolva-bench` file it printed. `ran` is false when no bench command is configured.
 */
export interface BenchProbe {
  ran: boolean;
  ok: boolean;
  benchmarks: readonly Benchmark[];
  output: string;
  /** How far a benchmark must move to count as changed: the `bench` module's limits. */
  limits: BenchLimits;
}
