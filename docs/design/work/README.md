# Work

Work is what tolva does with agents on one subject: implement a planned issue, fix the findings of
one rule, judge a dependency update. The shape of each work is data, not stage code: a recipe names
which tasks run, in what order, under which conditions and gates, and with what evidence. A new kind
of work, a new task, or a new gate is a plugin; no stage changes.

| Page                                | What it covers                                                         |
| ----------------------------------- | ---------------------------------------------------------------------- |
| [Classification](classification.md) | How a work gets its one work type, and how a person changes it         |
| [Recipes](recipes.md)               | Steps, conditions, gates, and evidence; the built-in types and recipes |
| [Tasks](tasks.md)                   | Task kinds and modes, which stage uses each, and prompt layers         |
| [Attempts](attempts.md)             | Running a task more than once and keeping one; per-work budgets        |
| [Evidence](evidence.md)             | What a recipe proves and where people see it                           |
| [Configuration](configuration.md)   | The base-branch policy and the `recipes.<workType>` settings           |

The plugin contract is in [interfaces/recipes.md](../interfaces/recipes.md), the code in
[runner](../structure/runner.md).

## Model

```
work type ─1:1─ recipe       (which tasks, in what order, under which gates)
work      ─1:N─ child work   (decomposition, a DAG)
work      ─1:N─ task         (one recipe step: reproduce / implement / verify / review …)
task      ─N:1─ task kind    (agent tasks only; a deterministic step has none)
task kind ─1:1─ system prompt = contract layer + kind layer, plus work-type, repository, owner layers
task      ─1:N─ attempt      (retry, best-of-N, climb round, panel member)
```

| Term       | What it is                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------- |
| Work       | One thing worth doing on one subject: a planned issue, a rule's findings, a pull request    |
| Work type  | What kind of work it is: `feature-slice`, `signal-fix`, `bug-fix`, `refactor`, …            |
| Recipe     | The ordered steps that do a work type                                                       |
| Child work | Work a parent splits into, each with its own type and recipe: a spec's planned issues       |
| Task       | One step of a recipe as it runs on one work: an agent call or a deterministic step          |
| Task kind  | What an agent task is: its mode, result schema, kind prompt layer, and allowed intents      |
| Attempt    | One try of a task: the single run, a retry, one of best-of-N, a climb round, a panel member |

A work type maps to exactly one recipe; one recipe may do several work types. A work is not a
[work item](../structure/scheduler.md#work-item): a work item is the scheduler's proposal to run a
loop on a subject, and running it may take up one work.

## Lifecycle

1. **Found by code.** A stage takes up one subject code found: a ready planned issue, one rule's
   findings, one pull request head. A model never chooses what to work on.
2. **Classified.** The work gets one work type, deterministic first, recorded as a fact, and
   overridable by a person ([classification](classification.md)). A caller that does only one type
   (Improve) names its recipe instead.
3. **Configured.** The type selects its recipe and its settings: guidance, agents, attempts, budget,
   and diff limit ([configuration](configuration.md)).
4. **Run.** The steps run in order in a worktree of the base. An agent step is one task, possibly
   tried several times ([attempts](attempts.md)); a deterministic step is code. A failing gate
   stops the recipe.
5. **Shown.** The result, with every step's status and evidence, is recorded and rendered in the
   pull request body and the Verify report ([evidence](evidence.md)).
6. **Judged elsewhere.** The pull request goes through Verify and Land like any other; whoever ran
   the recipe never grades the change.

## Stages and work

| Stage                                           | Work it runs (type → recipe)                                                                     | Judgment tasks around it                                               |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| [Build](../stages/build/README.md)              | `feature-slice` → `implement`, `bug-fix` → `bugfix`, `refactor` → `refactor`; child work by plan | `triage-idea`, `build-round`, `plan-spec`, `classify-work`             |
| [Improve](../stages/improve/README.md)          | `signal-fix` → `improve-fix` for an agent fix; a deterministic fix runs no agent                 | `rank`                                                                 |
| [Verify and Review](../stages/verify/README.md) | None: a pull request is classified only to pick its settings (`dependency-update` among them)    | `review`, `dependency-review`, `refute`, `judge-case`, `classify-work` |
| [Revise](../stages/revise.md)                   | No recipe: the edit tasks `repair-tests` and `resolve-conflicts`                                 | None                                                                   |
| [Land](../stages/land.md)                       | None                                                                                             | None                                                                   |
| [Release](../stages/release.md)                 | `release` → `release`: code builds the candidate; the recipe names its one judgment              | `draft-release-notes`                                                  |

Which stage or recipe uses each task kind is listed in [tasks](tasks.md#task-kinds).

## Invariants

- **Base-branch policy.** A recipe works from the default branch head, and everything that tunes it
  is read from the base branch, so a change never steers the recipe, the agents, or the gates that
  judge it ([base-branch policy](configuration.md#base-branch-policy)).
- **Untrusted data only in the user prompt.** Text from outside tolva's code (issues, pull
  requests, diffs, findings, test output, model output) is task data in the user prompt and never
  reaches the system prompt ([prompt layers](tasks.md#prompt-layers)).
- **Evidence from code.** Every gate is code. A step that requires evidence fails without it, and an
  agent step's evidence comes from the checked result, never from model-written fields
  ([evidence](evidence.md)).
- **Budgets.** Every call runs under the per-call and daily budgets
  ([LLM boundaries](../structure/llm.md#budgets)), and every call of one work, over all its steps and
  attempts, also counts against its type's budget ([attempts](attempts.md#budgets)).
