# Recipe contract

What a plugin implements to add a work type, a task kind, or a recipe. What the parts mean is in
[work](../work/README.md); how the runner runs them is in [runner](../structure/runner.md).

## Contract

The contracts live in `@tolva/plugin` (`recipes.ts`, `work-types.ts`) and are re-exported by
`@tolva/core`. A plugin contributes them in three categories: `workTypes`, `taskKinds`, and
`recipes`.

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
interface StepRecord { step: string; status: 'passed' | 'failed' | 'skipped'; detail?: string; evidence: Evidence[] }
interface StepContext {
  steps: StepRecord[]; // every earlier step, in order
  changed(): Promise<string[]>; // the work's files against the base
  isTest(path: string): boolean;
  tests(at: 'base' | 'head', overlay?: string[]): Promise<TestRun>; // { ran, ok, output }
  bench?(at: 'base' | 'head'): Promise<BenchProbe>; // { ran, ok, benchmarks, output, limits }
}
```

| Type                 | Rules                                                                                                                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WorkType`           | `id` is unique; `guidance` is the first part of the work-type prompt layer; exactly one recipe names it                                                                                       |
| `ClassificationRule` | `id` is unique among all work types' rules and recorded with a classification; `priority` is 0 when omitted; a rule that throws matches nothing                                               |
| `WorkProfile`        | What code knows before any model reads the work; `files` are the files it changes, or names when it has changed none                                                                          |
| `TaskKind`           | `result` is the JSON Schema of the report's `result`; `prompt` is the kind layer; `intents` are those its reports may propose                                                                 |
| `Recipe`             | `workTypes` it does; `steps` run in order                                                                                                                                                     |
| `AgentStep`          | Names a task kind; the stage binds the agent, the task its prompt function builds, and the checks                                                                                             |
| `DeterministicStep`  | Code that decides; it sees earlier steps and probes, and never calls a model                                                                                                                  |
| `StepContext`        | `tests` reports `ran: false` when the repository configures no test command; `overlay` copies files from the work over the base                                                               |
| `BenchProbe`         | The head benchmarks of the `tolva-bench` file `revise.bench` printed, with the `bench` module's limits; `ran: false` without a bench command; `bench` is absent where the stage measures none |

- **Agent steps** hold no prompt. An agent step's evidence comes from the checked value the binding
  returns, never from model-written fields.
- **Conditions** (`when`) name earlier steps only; a condition naming a later or unknown step, or
  two steps with one id, is refused before anything runs.
- **Evidence.** A step that requires evidence of a kind fails, even when its own checks pass, unless
  it produced at least one piece of that kind.
- **Task kinds.** The built-in task kinds are the [agent contract's kinds](agent-contract.md#result-schemas),
  one each, with the kind's reply schema and intents and an empty `prompt`: the code that builds
  each kind's task writes its instructions. A plugin may register a task kind of its own, but the
  runner runs only edit-mode kinds of the agent contract, since a kind's reply checks and kind layer
  come from the stage that binds it.

## Examples

**Built-ins.** `@tolva/plugin-recipes-builtin` (`packages/plugins/recipes/builtin/`) registers its
work types, one task kind per agent contract kind, and the recipes `implement`, `improve-fix`,
`perf`, `bugfix`, `refactor`, `dependency-update`, and `release` ([built-in recipes](../work/recipes.md#built-in-recipes)).
Its `red-green` and `differential` gates (`gates.ts`) and the `perf` recipe's `profile` and
`bench` gates (`bench-gates.ts`) are deterministic steps that read the step context only.

**A plugin.** [`examples/plugins/recipe`](../../../examples/plugins/recipe/index.ts) adds a
`docs-only:docs-fix` work type, whose rule matches a work that names or changes only documentation
files and whose guidance asks for documentation changes only, and a recipe for it: an
`implement-plan` agent step, then a deterministic gate that fails when anything but Markdown
changed.

```ts
export const docsRecipe: Recipe = {
  id: 'docs-only:docs-fix',
  summary: 'Edit the documentation, then require that nothing else changed',
  workTypes: [docsFix.id],
  steps: [
    { id: 'edit', type: 'agent', summary: 'Edit the docs', taskKind: 'implement-plan' },
    {
      id: 'docs-only',
      type: 'deterministic',
      summary: 'Only Markdown files changed',
      run: docsOnly,
    },
  ],
};
```
