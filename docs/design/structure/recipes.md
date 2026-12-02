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
| Work type     | What kind of work it is: `feature-slice`, `signal-fix`, `bug-fix`, `refactor`, …   | [Classified](#classification) per planned issue and pull request; implied by Improve    |
| Recipe        | The ordered steps that do a work type                                              | The call sequence inside a stage                                                        |
| Child work    | Work a parent splits into, each with its own type and recipe                       | `plan-spec` items, one planned issue each                                               |
| Task          | One step of a recipe as it runs on one work: an agent call or a deterministic step | One `runTask` or `runEdit` call, recorded as `agent/task` and `agent/report`            |
| Task kind     | What an agent task is: mode, result schema, prompt layer, allowed intents          | An [agent kind](../interfaces/agent-contract.md#result-schemas) in `agentKinds`         |
| System prompt | The task kind's prompt, built from layers ([layered prompts](#layered-prompts))    | One prompt function per kind in its stage                                               |
| Attempt       | One try of a task: a retry, one of best-of-N, one panel member                     | An [attempt strategy](#attempts) around a step; one attempt unless the caller picks one |

A work type maps to exactly one recipe; one recipe may do several work types. Which type a work has
is decided by [classification](#classification); a caller that does not classify yet (Improve)
chooses its recipe explicitly by id.

## Recipe contract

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

## Classification

Every work gets one work type, decided deterministically wherever code can tell, recorded, and
overridable by a person. `classifyWork` (`runtime/recipes/classify.ts`) takes the work's profile
and the work types the caller can do (those with exactly one recipe whose agent steps the caller
binds), and returns the first of:

| Source     | What decides                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `override` | The latest `/tolva type <work-type>` answer on the work's issue or pull request ([`work-type` decision](../interfaces/decisions.md#topics))             |
| `rule`     | The work types' rules over the profile: the highest priority that matches; one type, or it is ambiguous                                                 |
| `plan`     | The work type its plan gave it (a `plan-spec` item's `workType`; for a Build pull request, its planned issue's last type)                               |
| `judgment` | One bounded `classify-work` call among the candidates (the ambiguous types, else all), for free text only                                               |
| `default`  | The caller's fallback, which keeps what it did before classification: Build's `feature-slice`; a pull request not from Build has none and stays untyped |

- **Rules are contributed.** A work type carries its own `rules`, pure predicates over the
  profile: the origin (`build`, `improve`, `dependency`, `human`), the Improve rule, a dependency's
  jump, the labels, and the kind of each file the work names or changes (`test` by the ecosystems'
  test patterns, `docs`, `code`). A rule that throws matches nothing. The built-in rules type an
  issue labeled `bug` (`type: bug`, `kind/bug`, `…:bug`) as `bug-fix`, one labeled `refactor` as
  `refactor`, Improve's work on a rule as `signal-fix`, and an update bot's pull request (origin
  `dependency`, with the dependency and jump in its profile) as `dependency-update`, at a higher
  priority than the labels; `feature-slice` has none, since it is Build's fallback.
- **The model is bounded.** `classify-work` sees only the work's text and the candidate ids and
  summaries, its answer counts only when it names a candidate, and a result is reused for the same
  issue text rather than asked again. It runs only when nothing deterministic decided and the work
  is free text, never on a work whose rules or plan typed it.
- **Recorded as a fact.** Each classification is a `work/classified` event (type, source, reason,
  recipe) on the work's issue, bound to its text (on a [pull request](#pull-requests), to its
  head), and the pull request body says the type, why, and how to change it. A person's answer is a decision fact like any other: its `decision/answered`
  events are recorded, and it wins over every rule from the next implementation on.
- **Classified, then configured.** The work type selects the recipe (`recipeFor`) and its
  [settings](#configuration) (`typeSettings`): the work-type prompt layer is the work type's own
  `guidance` followed by the configured one, each agent step runs on the agent its task kind names
  there, and `diffLines` lowers the item's diff budget.

`stage:build --implement` classifies every planned issue it takes up from its labels, the files its
text names, its plan's type, and its text. Improve keeps choosing `improve-fix` by id: its work is
always `signal-fix`.

### Pull requests

`stage:verify` and `stage:review` classify every pull request they judge with the same pipeline
(`commands/stage/verify/work-type/`), over the work types that have exactly one recipe:

- **Profile** (`pullProfile`): the [origin](../stages/verify/README.md) (`human`, `build`,
  `improve`, `dependency`), the Improve rule its `tolva/improve/<rule>` branch names, the dependency
  of the largest jump and the jump (`selectionChange` in `verify/selection-change.ts`: `major`,
  `minor`, `patch`, else `other`), its labels, and the kind of every changed file. Only a person's
  pull request carries its title and body as free text.
- **Override**: the latest `/tolva type <work-type>` answer on the pull request (the `work-type`
  decision with subject `pull`); its `decision/answered` events are recorded when it has any, and a
  `/tolva type` comment is not listed among the verdict's answers that did not count.
- **Plan**: a Build pull request carries the type Build ran it as: the work-type marker
  (`<!-- tolva:work-type <id> -->`, `outbound/work-type-marker.ts`) the writer renders into the
  body it opens (Build passes the type as the `pull-open` write's `workType`), so CI, which has no
  local run log, reads it too. Without a marker (an older pull request) it is the type the planned
  issue (`Implements #N`) was last classified as; with neither, `feature-slice`. Like the Improve
  marker, it is read only on a pull request from tolva's own Build branches, and only the writer
  can put it there: the writer removes every tolva marker from the text it is given.
- **Judgment**: one `classify-work` call (stage `pull-classify`) only for a person's pull request
  that no answer or rule typed, only where a model may run (never under `--ci`, and in Review only
  when the review itself calls a model), only when the repository or owner config has a `recipes`
  entry (`configuresTypes`; without one no setting depends on the type, so an unlabeled person's
  pull request costs no call), and reused for the same title and body: the `work/classified` event
  carries the `digest` of the text it judged.
- **Recorded once per head**: `work/classified` on the pull request, bound to its head; a later run
  on the same head with the same type and source records nothing new.

The type then configures the judgment calls ([configuration](#configuration)):

| Stage          | What the type's settings change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stage:review` | `attempts.review` (else `attempts.refute`) as a `panel` makes the review a [panel](#attempts) of its members; `agents.review` (or `agents.dependency-review`) picks the reviewer and `agents.refute` the refuter; guidance is the `review`, `dependency-review`, and `refute` tasks' work-type layer; `budget.costUsd` caps each call; `budget` bounds the panel's extra rounds, and `budget.calls` a single review's calls too (the review, then at most `calls - 1` refutations; findings past it stay unverified) |
| `stage:verify` | `agents.judge-case` picks the agent that judges claim cases; guidance is their work-type layer; `budget.costUsd` caps each call                                                                                                                                                                                                                                                                                                                                                                                      |

Both reports say the type, why, and that `/tolva type <work-type>` on the pull request changes it
(or sets one when nothing typed it), in one line under the head.

## Decomposition

A Build spec is decomposed into child work by one `plan-spec` call, and each item carries its own
work type and a diff budget: the most lines of product code (test files do not count) its pull
request may add and remove together. Code holds the plan to the spec before anything is recorded:
keys are unique; dependencies name items of the plan that come before (so there is no cycle); every
claim is the spec's, and every claim of the spec belongs to some item or to an earlier item that
merged; the work type is registered; the budget is at most its work type's cap (`diffLines` of
its [configuration](#configuration), else 500 lines); and no item reuses the key of an earlier item. The item's work type
and budget are written into the summary's plan and the planned issue's body, where classification
reads the type back (`plan`).

An implementation that passes its recipe but changed more product lines than the item's budget
(lowered by its work type's `diffLines`) is
not proposed: the planned issue says so and is labeled `tolva:replan`, and the idea loses its plan
and `tolva:planned`, so the next run plans what is left again. That `plan-spec` call sees the
earlier items (merged ones, and the one over budget), must split the over-budget item under new
keys, and once its issues are open the open issues of the old plan it no longer has, the over-budget
one among them, are closed. While an idea has an open `tolva:replan` issue, none of its planned
issues is implemented.

## Runner

`packages/cli/src/runtime/recipes/` runs a recipe for a caller:

| File               | Role                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `run.ts`           | `runRecipe(recipe, run)`: validates, then runs the steps in order and returns a typed `RecipeOutcome`                        |
| `agent.ts`         | `bindAgent(binding)`: one agent step as a `runEdit` call recorded with `editEvents`; `stepEdit` reads it                     |
| `validate.ts`      | refuses repeated step ids, conditions on later steps, unknown or judgment kinds, missing bindings, probes                    |
| `select.ts`        | `recipeOf(registry, id)` for an explicit choice; `recipeFor(registry, workType)`, exactly one recipe                         |
| `classify.ts`      | `doableTypes`, `classifyWork`: a work's type, deterministic first; `typeSettings`: its settings and guidance                 |
| `classify-task.ts` | `classifyTask(work, candidates, revision)`: the bounded `classify-work` judgment task                                        |
| `probes.ts`        | `worktreeProbes(path, { base, test, isTest })`: the step context of a work's worktree                                        |
| `settings.ts`      | `recipeSettings(ctx, workType)`: a work type's [configuration](#configuration); `withWorkType` sets its guidance             |
| `evidence/`        | `collectAttempts`, `recipeResultOf`, `recipeResultEvent`; `evidenceLines`, `evidenceBlock` ([evidence](#evidence-and-gates)) |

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

- **Best-of-N and retry in a work.** `editAttempts` (`attempts/edit-run.ts`) is the attempt hook
  Build and Improve pass to `runRecipe`: it reads the step's task kind in `settings.attempts`
  ([configuration](#configuration)) and `editAttempt` (`attempts/choose.ts`) turns `retry: N` into
  N more tries and `bestOf: N` into N attempts. Under a strategy, `attemptTrees(path, base)` gives
  every attempt its own detached worktree of the base holding the work so far (earlier steps' edits
  included), the binding works there (`cwd(attempt)`), and `adopt(k)` makes the kept attempt the
  work's worktree before the next step runs. Each attempt is judged by the step's own gate (its
  checks and required evidence). Once every attempt has run, the passing ones are measured in
  their own worktrees, and only when two or more passed, since a lone passing attempt is kept
  anyway and measuring costs a full quality check: `productDiffLines` (product lines changed with
  test files left out) and the new signals (`attempts/signals.ts`): the stage's own measurement
  (`signalProbe`, the repository's checks as `signalsIn` runs them, which Improve's checks already
  use) counts the signal fingerprints the attempt's tree has that the work's worktree (the base
  plus earlier steps' kept edits) does not; the work's worktree is measured once per step. A fresh
  worktree has no installed dependencies, so a check that needs them can fail there: a measurement
  that fails is **missing**, never 0 (`attempt/result` leaves `newSignals` out and the evidence
  says "signals not measured"). The kept attempt is the first by `pickAttempt` (`@tolva/core`):
  a passing gate, then the fewest new signals, a missing count after every measured one, then the
  smallest product diff, then the earliest.
  A retry keeps its last attempt.
- **Panels.** Review and refute run as judgment calls, not recipe steps (#316), so the panel is a
  review function a caller chooses (`ReviewRequest.panel`, the members as `AgentChoice`s, each
  resolved by the picker's `chosen`; members whose runner is not available are left out, and with
  fewer than two the review runs as before). `stage:review` sets it from the
  [pull request's work type](#pull-requests): the members of its `attempts.review` panel, else of
  its `attempts.refute` panel. Each member reviews; findings are merged by
  fingerprint; each finding is refuted by the members that did not report it, one round per
  member. Two or more members reporting a finding count as one confirmation. `panelVerdict`
  (`@tolva/core`) keeps a finding only when every member that answered confirms it (the
  [evidence rule](../stages/verify/model.md#evidence-rules)); a unanimous refutation drops it, and a
  split makes it `disputed`: a `review/disputed` finding whose default effect is `decide` when
  high, so disagreement asks a person instead of blocking ([verdicts](../interfaces/verdicts.md)).
- **Budgets.** Every attempt's calls are recorded as they end and count against the daily budgets
  like any other call. One work also counts every attempt of every step against its
  `recipes.<workType>.budget` (`workSpend` in `runtime/limits/work.ts`): each call's cost is capped
  by what is left of it (`withinWork`), a step that starts with it spent fails without a call, and
  before every attempt after the first the strategy asks whether another attempt as costly as the
  costliest so far still fits today's budgets and the work's; when it does not, the remaining
  attempts are skipped and `attempt/result` says how many and why. A panel asks the daily budget
  the same before each extra review and each refutation round after the first, counting what it
  spent so far. A single review (no panel) holds to `budget.calls` too: its review call always
  runs, as a panel's first review does, and it refutes at most `calls - 1` findings; the others
  are left unverified, so they do not count.
- **Choice.** With no strategy configured for a kind, a step runs once in the work's worktree and
  records what it did before; with no `panel`, the review runs one reviewer and one refuter.

## Evidence and gates

Evidence is how a recipe shows a person, and later steps, why a step passed: the failing test a
reproduction wrote, the red-on-base, green-on-head run that proves it, the differential that shows a
refactor kept behavior. Gates are the same [verification](../stages/verify/README.md) principle
applied inside the work: whoever wrote a change never grades it, so every gate is code.

`runtime/recipes/evidence/` carries it to the people who review the result:

- **Collected.** `collectAttempts(record)` wraps the recorder a stage passes to `editAttempts`,
  passing every event on and keeping the `attempt/result`s; `recipeResultOf(outcome, attempts,
meta)` turns the outcome into a `RecipeResult`: every step's status, detail, agent, attempt
  kept, and evidence (never its edit outcome), each step's attempts, the test command its gates ran
  (`revise.test`), and the subject its agent calls are recorded on (`issue/<n>` for Build,
  `repository` for Improve).
- **In the pull request body.** `stage:build --implement` and `stage:improve` add a **Recipe
  evidence** block (`evidenceBlock`) when the recipe proved more than its edit: a step left
  evidence (a gate) or a step ran several attempts. It is one table row per step (gate, agent,
  attempt kept, evidence with its paths), one line per step that ran attempts (strategy, each
  attempt's agent, gate, new signals, and diff lines, the one kept, and those the budget skipped),
  the test command, and the `tolva operate:log` command that lists the recorded attempts. The single
  `implement` and `improve-fix` edits show nothing new.
- **Recorded on the pull request.** Once the pull request is open, the stage records the result
  as a `recipe/result` on `pull/<n>` at the commit it opened ([run log](run-log.md#kinds)), so
  Verify reads it without parsing the body. A run that opens no pull request (a failed gate, a
  blocked or declined agent, a replan over the diff budget, a held or stale proposal) records it
  on the work's own subject instead, `issue/<n>` for Build and `repository` for Improve, at the
  commit the recipe started from (`recipeResultOn`).
- **In the Verify report.** For a pull request from `build` or `improve`, Verify reads the latest
  `recipe/result` of the pull request and renders the same lines as a collapsed **Recipe
  evidence** section, paths linked into the commit tolva opened ([report](../stages/verify/report.md#layout)).
  It informs a person and never changes the verdict. The evidence is for the commit tolva opened:
  the recipe is not run again on heads pushed later (by Revise or a person), so once the head
  moves the section is marked stale (`info`) and names both commits.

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
- **Attempts** run through `RecipeRun.attempt` ([attempts](#attempts)). One strategy per kind,
  named by its key: `retry: N` more tries, `bestOf: N` (at least 2), or `panel` (at least two
  runner ids or `{ agent, model }`). `stage:build --implement` and `stage:improve` apply their edit
  kinds' `retry` and `bestOf`; `panel` is for judgment kinds and leaves an edit step at one attempt,
  and `stage:review` applies the `review` or `refute` kind's `panel`.
- **Limits** (`budget`, `diffLines`) use the same rule as every other limit: each config can only
  lower the other's, never raise it. `budget` bounds one work of the type across its tasks and
  attempts, under the [daily budgets](llm.md#budgets); `diffLines` caps the diff budget a
  planned item of the type may take and lowers the budget its implementation is held to
  ([decomposition](#decomposition)).

`recipeSettings(ctx, workType)` (`runtime/recipes/settings.ts`) is the one accessor: it returns the
work type's guidance, agent choices, attempt strategies (`{ strategy: 'retry', times }`,
`{ strategy: 'bestOf', n }`, `{ strategy: 'panel', members }`), budget, and diff limit, combined as
above; `withWorkType(task, settings)` sets the work-type layer. `stage:build --implement` reads it
for the classified work type of each planned issue (guidance, the agent of every agent step, and
`diffLines`), `stage:improve` for `signal-fix` (guidance and the agent of its one step), and
`stage:verify` and `stage:review` for the [pull request's type](#pull-requests). `repo:doctor` warns about a `recipes` entry naming a work type or a task kind no plugin
registers ([repo:doctor](../interfaces/cli/repo.md#repodoctor)).

## Built-in recipes

`packages/plugins/recipes/builtin/` (`@tolva/plugin-recipes-builtin`) registers the work types, one
task kind per agent kind, and five recipes:

| Recipe              | Work type           | Steps                                                                                           | Caller                           |
| ------------------- | ------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------- |
| `implement`         | `feature-slice`     | `implement` (`implement-plan`)                                                                  | `stage:build --implement`        |
| `improve-fix`       | `signal-fix`        | `fix` (`fix-signals`)                                                                           | `stage:improve`                  |
| `bugfix`            | `bug-fix`           | `reproduce` (`reproduce-bug`, evidence `failing-test`) → `fix` (`implement-plan`) → `red-green` | `stage:build --implement`        |
| `refactor`          | `refactor`          | `refactor` (`implement-plan`) → `differential`                                                  | `stage:build --implement`        |
| `dependency-update` | `dependency-update` | `review` (`dependency-review`)                                                                  | `stage:review` (as its judgment) |

- `implement` and `improve-fix` are the two edits that existed before recipes, with the same tasks,
  checks, rounds, and run log events; each stage binds its step and reads the edit outcome back.
- In `stage:build --implement`, every `implement-plan` step is the planned issue's
  `implement-plan` task and checks, and a `reproduce-bug` step is `reproduceTask` on the planned
  issue, checked to have written test files only (refused otherwise) without weakening any. The
  pull request is opened from the last agent step's edit when the recipe passes; a failing gate is
  a `rejected` round naming the gate.
- `red-green` runs only after a passing reproduction. It runs the tests at the base with the
  reproduction's test files copied over it, which must fail, then at the head, which must pass; with
  no test command it fails, since a bug fix without a runnable reproduction proves nothing.
- `differential` fails when the refactor changed a test file, then requires the tests to pass at the
  base and at the head alike.
- `dependency-update` is a recipe of its own rather than a reuse of `implement`: an update bot's
  pull request is never built by tolva, and reusing an edit recipe would make the type one Build
  could classify a planned issue as. Its one step names the judgment `stage:review` already makes
  on the update (the `dependency-review` kind), so `recipes.dependency-update` sets that call's
  agent (`agents.dependency-review`), guidance, and budget. The runner does not run judgment kinds
  (#316), and Build binds only `implement-plan` and `reproduce-bug`, so no stage runs it as steps.

## Layered prompts

A task kind's system prompt is built from layers ([prompt layers](llm.md#prompt-layers)): the
contract layer (schema, safety, intents, evidence; never overridable), the task kind layer, then
guidance for the work type (`guidance.workType` on the task: the classified work type's own
`guidance`, then `recipes.<workType>.guidance`, [configuration](#configuration)), the repository
(from the base branch), and the owner. `TaskKind.prompt` is still empty: each kind's prompt function
(`implementTask`, `fixTask`, `reproduceTask` in `runtime/recipes/`) writes fixed instructions and
attaches the task's data, which stays in the user prompt.

## Related work

- [Layered prompts](#layered-prompts) (#316): prompts from task kinds and layers.
- [Classification](#classification) (#318): a work type per work, deterministic first; it calls
  `recipeFor`. Verify and Review classify pull requests ([pull requests](#pull-requests), #331);
  Improve does not classify.
- [Attempts](#attempts) (#319): retry, best-of-N, and panels.
- [Configuration](#configuration) (#320): guidance, agents, attempts, budgets, and diff limits per
  work type from the base branch and the owner config.
