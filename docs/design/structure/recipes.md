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
| Attempt       | One try of a task: a retry, one of best-of-N, one panel member                     | An [attempt strategy](#attempts) around a step; one attempt unless the caller picks one |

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

| File          | Role                                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| `run.ts`      | `runRecipe(recipe, run)`: validates, then runs the steps in order and returns a typed `RecipeOutcome`     |
| `agent.ts`    | `bindAgent(binding)`: one agent step as a `runEdit` call recorded with `editEvents`; `stepEdit` reads it  |
| `validate.ts` | refuses repeated step ids, conditions on later steps, unknown or judgment kinds, missing bindings, probes |
| `select.ts`   | `recipeOf(registry, id)` for an explicit choice; `recipeFor(registry, workType)`, exactly one recipe      |
| `probes.ts`   | `worktreeProbes(path, { base, test, isTest })`: the step context of a work's worktree                     |

The outcome lists every step that ran or was skipped with its status, detail, evidence, and, for an
agent step, its edit outcome; it is `passed`, or `failed` with the gate that stopped it. Each agent
call is recorded exactly as before: one `agent/task` per call and one `agent/report` per reply or
runner failure, under the stage and subject the binding gives ([run log](run-log.md)). The runner
writes nothing else; what the outcome means (a pull request, a comment, a hold) stays with the
stage.

**Attempts.** Every step that runs goes through one function, `RecipeRun.attempt(step, execute)`,
which runs it once when omitted ([attempts](#attempts)).

## Attempts

An attempt is one try of a task. The runner calls `execute(attempt?)`; an attempt strategy calls it
once per attempt with `{ index }`, the binding of an agent step is built per attempt with that
index (so each attempt can have its own worktree or agent), and every `agent/task` and
`agent/report` of the attempt carries `attempt: <index>`. The single attempt passes no index and
records exactly what it did before attempts existed. A strategy returns one step record, with the
`attempt` it kept and the `agent` that ran it, and records one `attempt/result`
([run log](run-log.md#kinds)).

| Strategy | Where                                    | What it does                                                                                                                        |
| -------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| single   | `attempts/strategy.ts` (`singleAttempt`) | Runs the step once; the default                                                                                                     |
| `retry`  | `attempts/retry.ts`                      | Runs the step again while it fails, up to `attempts`; the last attempt is the record                                                |
| `bestOf` | `attempts/best-of.ts`                    | Runs up to `attempts` edits one after another, each in its own worktree, and keeps one in code (below)                              |
| panel    | `commands/stage/review/panel.ts`         | Judgment: several agents review, the findings are merged, and the members refute what they did not report; combined in code (below) |

- **Best-of-N.** Each attempt is judged by the step's own gate (its checks and required evidence);
  a passing one is measured by the caller's `measure` (new signals, product lines changed). The
  kept attempt is the first by `pickAttempt` (`@tolva/core`): a passing gate, then the fewest new
  signals, then the smallest product diff, then the earliest. `attemptTrees(path, base)` gives
  attempt 0 the work's own worktree and every other a detached worktree of the base, `adopt(k)`
  makes the kept attempt's changes the work's, and `productDiffLines` counts the product lines an
  attempt changed (test files left out, new files included). The binding may give attempt `k`
  another agent, so different agents compete.
- **Panels.** Review and refute run as judgment calls, not recipe steps (#316), so the panel is a
  review function a caller chooses (`ReviewRequest.panel`, the number of members, drawn in order
  from the available agents, `PickedAgents.panel`). Each member reviews; findings are merged by
  fingerprint; each finding is refuted by the members that did not report it, one round per
  member. Two or more members reporting a finding count as one confirmation. `panelVerdict`
  (`@tolva/core`) keeps a finding only when every member that answered confirms it (the
  [evidence rule](../stages/verify/model.md#evidence-rules)); a unanimous refutation drops it, and a
  split makes it `disputed`: a `review/disputed` finding whose default effect is `decide` when
  high, so disagreement asks a person instead of blocking ([verdicts](../interfaces/verdicts.md)).
- **Budgets.** Every attempt's calls are recorded as they end and count against the daily budgets
  like any other call. Before every attempt after the first, the strategy asks its `budget` whether
  another attempt as costly as the costliest so far still fits (`attemptBudget` in
  `runtime/limits/`, from the day's spending and `agents.budget.daily`); when it does not, the
  remaining attempts are skipped and `attempt/result` says how many and why. A panel asks the same
  before each extra review and each refutation round after the first, counting what it spent so far.
- **Choice.** The caller passes the strategy; with none, a step runs once, and with no `panel`, the
  review runs one reviewer and one refuter as before. Configuring it per work type is #320.

## Evidence and gates

Evidence is how a recipe shows a person, and later steps, why a step passed: the failing test a
reproduction wrote, the red-on-base, green-on-head run that proves it, the differential that shows a
refactor kept behavior. It sits in the step records today; it goes into the pull request body and
the Verify report as recipes grow callers. Gates are the same [verification](../stages/verify/README.md)
principle applied inside the work: whoever wrote a change never grades it, so every gate is code.

## Base-branch policy

A recipe works in a worktree of the default branch head, and the commit it starts from is the base
its gates compare against. The configuration that selects and tunes recipes (#320) is read from the
base branch through the same [policy](../../../packages/cli/src/runtime/config/policy.ts) as every
other repository setting, so a pull request never changes the recipe or the gates that judge it. A
recipe's test command is the base branch's `revise.test`.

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
guidance for the work type (`guidance.workType` on the task, which a recipe fills), the repository
(from the base branch), and the owner. `TaskKind.prompt` is still empty: each kind's prompt function
(`implementTask`, `fixTask`, `reproduceTask` in `runtime/recipes/`) writes fixed instructions and
attaches the task's data, which stays in the user prompt.

## Related work

- [Layered prompts](#layered-prompts) (#316): prompts from task kinds and layers.
- Classification (#318): a work type per work, deterministic first; it calls `recipeFor`.
- [Attempts](#attempts) (#319): retry, best-of-N, and panels.
- Configuration (#320): recipes, agents, and budgets per work type from the base branch and owner.
