# Configuration

`recipes.<workType>` tunes one work type, in the repository's `.tolva/config.yml` and in the owner
config. The contract layer, the steps, and the gates are not configurable.

## Base-branch policy

A recipe works in a worktree of the default branch head, and the commit it starts from is the base
its gates compare against. Everything that tunes it is read from that base, through the same policy
as every other repository setting: `recipes`, the guidance files, the repository prompt layer, and
the test command (`revise.test`), and the bench and profile commands (`revise.bench`,
`revise.profile`) the `perf` recipe runs. A pull request therefore never changes the recipe, the agents, or
the gates that judge it. With the working tree's config (a plain local run) there is no base commit,
so no guidance file is read.

## Settings

```yaml
# .tolva/config.yml on the default branch
recipes:
  bug-fix:
    guidance: .tolva/recipes/bug-fix.md # added to the work-type prompt layer
    agents:
      reproduce-bug: { agent: codex } # a runner id from agents.order
      implement-plan: { agent: claude, model: opus }
    attempts:
      implement-plan: { bestOf: 2 } # or retry: N, climb: N, or panel: [claude, codex]
    budget: { calls: 8, costUsd: 4 } # one work of the type, over all its calls
    diffLines: 300 # changed product lines one work may produce
```

| Key         | Repository                                                  | Owner           | Combined                          |
| ----------- | ----------------------------------------------------------- | --------------- | --------------------------------- |
| `guidance`  | A file under `.tolva/`, read from the base                  | The text itself | Repository file, then owner text  |
| `agents`    | Per task kind: `agent` (a runner id), `model`               | The same        | The owner's entry for a kind wins |
| `attempts`  | Per task kind: `retry: N`, `bestOf: N`, `climb: N`, `panel` | The same        | The owner's entry for a kind wins |
| `budget`    | `calls`, `costUsd` for one work                             | The same        | Each the lower of the two         |
| `diffLines` | Changed lines of product code for one work                  | The same        | The lower of the two              |

- **Guidance** adds to the work-type [prompt layer](tasks.md#prompt-layers), after the work type's
  own guidance; it never replaces anything. The repository's is a path that must stay under
  `.tolva/`; a file the base branch does not have is skipped, and a file is cut at 20,000
  characters like every guidance file.
- **Agents.** A kind's `agent` names a runner id; the step gets that runner, with the `model` passed
  to it, while the runner is known and on the `PATH`, and the agent picked as usual otherwise. A
  `model` alone applies to the picked runner. The owner runs the agents, so the owner's choice wins.
- **Attempts.** One strategy per kind, named by its key: `retry: N` more tries, `bestOf: N` (at
  least 2), `climb: N` rounds, or `panel` (at least two runner ids or `{ agent, model }`); see [attempts](attempts.md).
- **Limits.** `budget` and `diffLines` follow the rule of every limit: each config can only lower
  the other's, never raise it. `budget` bounds one work of the type over all its tasks and attempts,
  under the [daily budgets](../structure/llm.md#budgets) ([attempts](attempts.md#budgets));
  `diffLines` caps the diff budget a planned item of the type may take and lowers the budget its
  implementation is held to ([decomposition](../stages/build/planning.md#decomposition)).

## Where settings apply

| Stage   | What the type's settings change                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Build   | For each planned issue's classified type: guidance, the agent and attempts of every agent step, the work's budget, and `diffLines`                                                                                                                                                                                                                                                                                                         |
| Improve | For `signal-fix`: guidance, the agent and attempts of its one step, and the work's budget; for `perf-improve`: guidance, the agent and rounds (`climb`) of its `climb` step, and the work's budget                                                                                                                                                                                                                                         |
| Review  | For the [pull request's type](classification.md#pull-requests): `agents.review` (or `agents.dependency-review`) and `agents.refute` pick the reviewer and refuter; guidance is the work-type layer of those tasks; `attempts.review` (else `attempts.refute`) as a `panel` makes the review a panel; `budget.costUsd` caps each call, and `budget` bounds the panel's extra rounds and a single review's refutations (at most `calls - 1`) |
| Verify  | For the pull request's type: `agents.judge-case` picks the agent that judges claim cases, and `agents.judge-tradeoff`, when set, turns on the [intent check](../stages/verify/tradeoff.md#intent-check) and picks its agent; guidance is their work-type layer; `budget.costUsd` caps each call                                                                                                                                            |
| Release | For `release`: `agents.draft-release-notes` picks the agent that writes the notes' prose, guidance is its work-type layer, and `budget.costUsd` caps the call                                                                                                                                                                                                                                                                              |

## Checks

`repo:doctor` warns about a `recipes` entry, in either config, that names a work type no plugin
registers (listing the known ones), or a task kind under `agents` or `attempts` that no plugin
registers ([repo:doctor](../interfaces/cli/repo.md#repodoctor)). An invalid value, such as
`bestOf: 1` or a guidance path outside `.tolva/`, is a config error.
