# Configuration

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
  [prompt layer](tasks.md#prompt-layers), which only adds. A path outside `.tolva/` is refused, and a
  file the base branch does not have is skipped. With the working tree's config there is no base
  commit, so no file is read.
- **Agents.** A kind's `agent` names a runner id; the picker (`taskAgent`) gives that runner, with the
  `model` passed to it (`AgentRunner.create(env, { model })`), while it is known and on the PATH, and
  falls back to the agent picked as before otherwise. A `model` alone applies to the picked runner.
  The owner runs the agents, so the owner's choice for a kind wins.
- **Attempts** run through `RecipeRun.attempt` ([attempts](attempts.md)). One strategy per kind,
  named by its key: `retry: N` more tries, `bestOf: N` (at least 2), or `panel` (at least two
  runner ids or `{ agent, model }`). `stage:build --implement` and `stage:improve` apply their edit
  kinds' `retry` and `bestOf`; `panel` is for judgment kinds and leaves an edit step at one attempt,
  and `stage:review` applies the `review` or `refute` kind's `panel`.
- **Limits** (`budget`, `diffLines`) use the same rule as every other limit: each config can only
  lower the other's, never raise it. `budget` bounds one work of the type across its tasks and
  attempts, under the [daily budgets](../structure/llm.md#budgets); `diffLines` caps the diff budget a
  planned item of the type may take and lowers the budget its implementation is held to
  ([decomposition](../stages/build/planning.md#decomposition)).

`recipeSettings(ctx, workType)` (`runtime/recipes/settings.ts`) is the one accessor: it returns the
work type's guidance, agent choices, attempt strategies (`{ strategy: 'retry', times }`,
`{ strategy: 'bestOf', n }`, `{ strategy: 'panel', members }`), budget, and diff limit, combined as
above; `withWorkType(task, settings)` sets the work-type layer. `stage:build --implement` reads it
for the classified work type of each planned issue (guidance, the agent of every agent step, and
`diffLines`), `stage:improve` for `signal-fix` (guidance and the agent of its one step), and
`stage:verify` and `stage:review` for the [pull request's type](classification.md#pull-requests). `repo:doctor` warns about a `recipes` entry naming a work type or a task kind no plugin
registers ([repo:doctor](../interfaces/cli/repo.md#repodoctor)).

## Base-branch policy

A recipe works in a worktree of the default branch head, and the commit it starts from is the base
its gates compare against. The configuration that tunes recipes ([configuration](<>)) is
read from the base branch through the same [policy](../../../packages/cli/src/runtime/config/policy.ts)
as every other repository setting, so a pull request never changes the recipe, the agents, or the
gates that judge it. A recipe's test command is the base branch's `revise.test`.
