# Recipe contract

## Contract

The contracts live in `@tolva/plugin` (`recipes.ts`) and are re-exported by `@tolva/core`. A plugin
contributes them in three categories: `workTypes`, `taskKinds`, and `recipes`.

<!-- prettier-ignore -->
```ts
interface WorkType { id: string; summary: string; guidance?: string; rules?: ClassificationRule[] }
interface ClassificationRule { id: string; summary: string; priority?: number; matches(work: WorkProfile): boolean }
interface WorkProfile { origin: string; rule?: string; dependency?: { name: string; jump: 'major' | 'minor' | 'patch' | 'other' };
  labels: string[]; files: { path: string; kind: 'test' | 'docs' | 'code' }[]; text?: { title: string; body: string } }
interface TaskKind { id: string; mode: 'judgment' | 'edit'; result: JsonSchema; prompt: string; intents: IntentKind[] }
interface Recipe { id: string; summary: string; workTypes: string[]; steps: RecipeStep[] }

type RecipeStep = AgentStep | DeterministicStep;
interface StepBase {
  id: string;
  summary: string;
  when?: { step: string; status: ('passed' | 'failed' | 'skipped')[] }[]; // every one must hold
  gate?: boolean; // a failure stops the recipe; true when omitted
  evidence?: { kind: string; summary: string }; // what a passing step must leave behind
}
interface AgentStep extends StepBase { type: 'agent'; taskKind: string }
interface DeterministicStep extends StepBase { type: 'deterministic'; run(context: StepContext): Promise<StepResult> }

interface StepResult { status: 'passed' | 'failed'; detail?: string; evidence?: Evidence[] }
interface Evidence { kind: string; detail: string; paths: string[] }
interface StepContext {
  steps: StepRecord[]; // every earlier step, in order
  changed(): Promise<string[]>; // the work's files against the base
  isTest(path: string): boolean;
  tests(at: 'base' | 'head', overlay?: string[]): Promise<TestRun>; // { ran, ok, output }
}
```

- **Agent steps** name a task kind; the recipe does not hold the prompt. The stage that runs the
  recipe binds each agent step to its agent, the task its existing prompt function builds, and the
  checks that decide it. Prompts move to task kinds with [layered prompts](../work/tasks.md#prompt-layers).
- **Deterministic steps** are code in the plugin. They see the earlier steps' records and probe the
  work's worktree through the step context: its changes against the base, and test runs at the base
  (optionally with files copied from the work over it) or at the head. They never call a model.
- **Conditions** (`when`) read the status of earlier steps only, so the order is a plain sequence
  with skips; a condition naming a later or unknown step is refused before anything runs.
- **Gates.** A failing step stops the recipe unless it says `gate: false`.
- **Evidence.** A step that requires evidence of a kind fails, even when its own checks pass, unless
  it produced at least one piece of that kind. An agent step's evidence comes from the checked value
  the binding returns, never from model-written fields.

The built-in task kinds are the [agent contract's kinds](agent-contract.md#result-schemas),
one each, with the kind's reply schema and intents and an empty prompt layer. A plugin may register
a task kind of its own, but the runner runs only edit-mode kinds of the agent contract today: running
other kinds needs their reply checks and prompt layer to come from the task kind (#316).
