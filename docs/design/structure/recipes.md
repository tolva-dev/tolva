# Recipes

Every kind of work tolva does with an agent used to be one hard-coded call: Build implemented every
planned issue with the same `implement-plan` edit, and Improve fixed every rule's findings with the
same `fix-signals` edit. Recipes make the shape of the work data: which tasks run, in what order,
under which conditions and gates, and with what evidence. A new kind of work, a new task, or a new
gate is a plugin; no stage changes. Umbrella issue #315.

## Model

```
work type ─1:1─ recipe       (which tasks, in what order, under which gates)
work      ─1:N─ child work   (decomposition, a DAG)
work      ─1:N─ task         (one recipe step: reproduce / implement / verify / review …)
task      ─N:1─ task kind    (an agent kind; a deterministic step has none)
task kind ─1:1─ system prompt = contract layer + kind layer, plus work-type, repository, owner layers
task      ─1:N─ attempt      (retry, best-of-N, panel member)
```

| Term          | What it is                                                                         | Today                                                                                   |
| ------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Work          | One thing worth doing on one subject: a planned issue, a rule's findings, a bug    | A [work item](scheduler.md#work-item) (`improve`, `revise`, …) or a planned Build issue |
| Work type     | What kind of work it is: `feature-slice`, `signal-fix`, `bug-fix`, `refactor`      | Implied by the stage that picked the work                                               |
| Recipe        | The ordered steps that do a work type                                              | The call sequence inside a stage                                                        |
| Child work    | Work a parent splits into, each with its own type and recipe                       | `plan-spec` items, one planned issue each                                               |
| Task          | One step of a recipe as it runs on one work: an agent call or a deterministic step | One `runTask` or `runEdit` call, recorded as `agent/task` and `agent/report`            |
| Task kind     | What an agent task is: mode, result schema, prompt layer, allowed intents          | An [agent kind](../interfaces/agent-contract.md#result-schemas) in `agentKinds`         |
| System prompt | The task kind's prompt, built from layers ([layered prompts](#layered-prompts))    | One prompt function per kind in its stage                                               |
| Attempt       | One try of a task: a retry, one of best-of-N, one panel member                     | `runEdit`'s rounds in one session; no attempts yet                                      |

A work type maps to exactly one recipe; one recipe may do several work types. Which type a work has
is decided by classification (#318); until then, a caller chooses its recipe explicitly by id.

## Recipe contract

The contracts live in `@tolva/plugin` (`recipes.ts`) and are re-exported by `@tolva/core`. A plugin
contributes them in three categories: `workTypes`, `taskKinds`, and `recipes`.

<!-- prettier-ignore -->
```ts
interface WorkType { id: string; summary: string }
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
  checks that decide it. Prompts move to task kinds with [layered prompts](#layered-prompts).
- **Deterministic steps** are code in the plugin. They see the earlier steps' records and probe the
  work's worktree through the step context: its changes against the base, and test runs at the base
  (optionally with files copied from the work over it) or at the head. They never call a model.
- **Conditions** (`when`) read the status of earlier steps only, so the order is a plain sequence
  with skips; a condition naming a later or unknown step is refused before anything runs.
- **Gates.** A failing step stops the recipe unless it says `gate: false`.
- **Evidence.** A step that requires evidence of a kind fails, even when its own checks pass, unless
  it produced at least one piece of that kind. An agent step's evidence comes from the checked value
  the binding returns, never from model-written fields.

The built-in task kinds are the [agent contract's kinds](../interfaces/agent-contract.md#result-schemas),
one each, with the kind's reply schema and intents and an empty prompt layer. A plugin may register
a task kind of its own, but the runner runs only edit-mode kinds of the agent contract today: running
other kinds needs their reply checks and prompt layer to come from the task kind (#316).

## Runner

`packages/cli/src/runtime/recipes/` runs a recipe for a caller:

| File          | Role                                                                                                             |
| ------------- | ---------------------------------------------------------------------------------------------------------------- |
| `run.ts`      | `runRecipe(recipe, run)`: validates, then runs the steps in order and returns a typed `RecipeOutcome`            |
| `agent.ts`    | `bindAgent(binding)`: one agent step as a `runEdit` call recorded with `editEvents`; `stepEdit` reads it         |
| `validate.ts` | refuses repeated step ids, conditions on later steps, unknown or judgment kinds, missing bindings, probes        |
| `select.ts`   | `recipeOf(registry, id)` for an explicit choice; `recipeFor(registry, workType)`, exactly one recipe             |
| `probes.ts`   | `worktreeProbes(path, { base, test, isTest })`: the step context of a work's worktree                            |
| `settings.ts` | `recipeSettings(ctx, workType)`: a work type's [configuration](#configuration); `withWorkType` sets its guidance |

The outcome lists every step that ran or was skipped with its status, detail, evidence, and, for an
agent step, its edit outcome; it is `passed`, or `failed` with the gate that stopped it. Each agent
call is recorded exactly as before: one `agent/task` per call and one `agent/report` per reply or
runner failure, under the stage and subject the binding gives ([run log](run-log.md)). The runner
writes nothing else; what the outcome means (a pull request, a comment, a hold) stays with the
stage.

**Attempts.** Every step that runs goes through one function, `RecipeRun.attempt(step, execute)`,
which runs it once when omitted. Attempts (#319) wrap a step there: retry it, run it N times and
pick, or run a panel, and return one record.

## Evidence and gates

Evidence is how a recipe shows a person, and later steps, why a step passed: the failing test a
reproduction wrote, the red-on-base, green-on-head run that proves it, the differential that shows a
refactor kept behavior. It sits in the step records today; it goes into the pull request body and
the Verify report as recipes grow callers. Gates are the same [verification](../stages/verify/README.md)
principle applied inside the work: whoever wrote a change never grades it, so every gate is code.

## Base-branch policy

A recipe works in a worktree of the default branch head, and the commit it starts from is the base
its gates compare against. The configuration that tunes recipes ([configuration](#configuration)) is
read from the base branch through the same [policy](../../../packages/cli/src/runtime/config/policy.ts)
as every other repository setting, so a pull request never changes the recipe, the agents, or the
gates that judge it. A recipe's test command is the base branch's `revise.test`.

## Configuration

`recipes.<workType>` tunes one work type, in the repository's `.tolva/config.yml` (read from the base
branch, never a pull request head) and in the owner config. The contract layer, the steps, and the
gates are not configurable.

```yaml
# .tolva/config.yml on the default branch
recipes:
  bug-fix:
    guidance: .tolva/recipes/bug-fix.md # added to the work-type prompt layer
    agents:
      reproduce-bug: { agent: codex } # a runner id from agents.order
      implement-plan: { agent: claude, model: opus }
    attempts:
      implement-plan: { bestOf: 2 } # or retry: N, or panel: [claude, codex]
    budget: { calls: 8, costUsd: 4 } # one work of the type, over all its calls
    diffLines: 300 # changed product lines one work may produce
```

| Setting     | Repository                                      | Owner           | Combined                          |
| ----------- | ----------------------------------------------- | --------------- | --------------------------------- |
| `guidance`  | A file under `.tolva/`, read from the base      | The text itself | Repository file, then owner text  |
| `agents`    | Per task kind: `agent` (runner id), `model`     | The same        | The owner's entry for a kind wins |
| `attempts`  | Per task kind: `retry: N`, `bestOf: N`, `panel` | The same        | The owner's entry for a kind wins |
| `budget`    | `calls`, `costUsd` for one work                 | The same        | Each the lower of the two         |
| `diffLines` | Changed lines of product code for one work      | The same        | The lower of the two              |

- **Guidance** is read with the config from the base branch commit (`guidanceAt`), cut at 20,000
  characters like every guidance file, and becomes the task's `guidance.workType`, the `work-type`
  [prompt layer](llm.md#prompt-layers), which only adds. A path outside `.tolva/` is refused, and a
  file the base branch does not have is skipped. With the working tree's config there is no base
  commit, so no file is read.
- **Agents.** A kind's `agent` names a runner id; the picker (`taskAgent`) gives that runner, with the
  `model` passed to it (`AgentRunner.create(env, { model })`), while it is known and on the PATH, and
  falls back to the agent picked as before otherwise. A `model` alone applies to the picked runner.
  The owner runs the agents, so the owner's choice for a kind wins.
- **Attempts** are parsed and validated only; strategies run through `RecipeRun.attempt` (#319). One
  strategy per kind, named by its key: `retry: N` more tries, `bestOf: N` (at least 2), or `panel`
  (at least two runner ids or `{ agent, model }`).
- **Limits** (`budget`, `diffLines`) use the same rule as every other limit: each config can only
  lower the other's, never raise it. `budget` bounds one work of the type across its tasks and
  attempts, under the [daily budgets](llm.md#budgets); `diffLines` is the diff budget a
  work of the type plans against (#318).

`recipeSettings(ctx, workType)` (`runtime/recipes/settings.ts`) is the one accessor: it returns the
work type's guidance, agent choices, attempt strategies (`{ strategy: 'retry', times }`,
`{ strategy: 'bestOf', n }`, `{ strategy: 'panel', members }`), budget, and diff limit, combined as
above; `withWorkType(task, settings)` sets the work-type layer. `stage:build --implement`
(`feature-slice`) and `stage:improve` (`signal-fix`) use its guidance and the agent for their one
agent step. `repo:doctor` warns about a `recipes` entry naming a work type or a task kind no plugin
registers ([repo:doctor](../interfaces/cli/repo.md#repodoctor)).

## Built-in recipes

`packages/plugins/recipes/builtin/` (`@tolva/plugin-recipes-builtin`) registers the work types, one
task kind per agent kind, and four recipes:

| Recipe        | Work type       | Steps                                                                                           | Caller                    |
| ------------- | --------------- | ----------------------------------------------------------------------------------------------- | ------------------------- |
| `implement`   | `feature-slice` | `implement` (`implement-plan`)                                                                  | `stage:build --implement` |
| `improve-fix` | `signal-fix`    | `fix` (`fix-signals`)                                                                           | `stage:improve`           |
| `bugfix`      | `bug-fix`       | `reproduce` (`reproduce-bug`, evidence `failing-test`) → `fix` (`implement-plan`) → `red-green` | none yet (#318)           |
| `refactor`    | `refactor`      | `refactor` (`implement-plan`) → `differential`                                                  | none yet (#318)           |

- `implement` and `improve-fix` are the two edits that existed before recipes, with the same tasks,
  checks, rounds, and run log events; each stage binds its step and reads the edit outcome back.
- `red-green` runs only after a passing reproduction. It runs the tests at the base with the
  reproduction's test files copied over it, which must fail, then at the head, which must pass; with
  no test command it fails, since a bug fix without a runnable reproduction proves nothing.
- `differential` fails when the refactor changed a test file, then requires the tests to pass at the
  base and at the head alike.

## Layered prompts

A task kind's system prompt is built from layers ([prompt layers](llm.md#prompt-layers)): the
contract layer (schema, safety, intents, evidence; never overridable), the task kind layer, then
guidance for the work type (`guidance.workType` on the task, from `recipes.<workType>.guidance`,
[configuration](#configuration)), the repository (from the base branch), and the owner. `TaskKind.prompt` is still empty: each kind's prompt function
(`implementTask`, `fixTask`, `reproduceTask` in `runtime/recipes/`) writes fixed instructions and
attaches the task's data, which stays in the user prompt.

## Related work

- [Layered prompts](#layered-prompts) (#316): prompts from task kinds and layers.
- Classification (#318): a work type per work, deterministic first; it calls `recipeFor`.
- Attempts (#319): retry, best-of-N, and panels through `RecipeRun.attempt`.
- [Configuration](#configuration) (#320): guidance, agents, attempts, budgets, and diff limits per
  work type from the base branch and the owner config.
