---
title: Agents, models, and budgets
description: Pick the agent and model per task, run attempts, and cap what model calls may spend per call, per day, and per work.
sidebar:
  order: 5
---

tolva runs coding agents through their CLIs: Claude Code (`claude`) and Codex (`codex`), installed
and logged in on your machine. Each call is one bounded task with a time and cost budget, and every
call's cost is recorded in the run log.

## Which agent runs

```yaml
# ~/.config/tolva/config.yml
agents:
  order: [claude, codex] # preference order of the runners on the PATH
  env: [AWS_PROFILE] # extra variables passed to agents; forge credentials are always dropped
  guidance: Prefer small functions. # appended to every task; cannot change the contract
```

Runners are picked from `agents.order` among those whose command is on the PATH. In a review the
first one reviews and the second refutes its findings, so with two runners a finding is checked by a
different model than the one that reported it.

## Per work type

`recipes.<workType>` picks the agent and model per task kind, attempts, a budget for one work, and
a diff limit. It goes in `.tolva/config.yml` on the default branch, in the owner config, or both:

```yaml
recipes:
  bug-fix:
    guidance: .tolva/recipes/bug-fix.md # repository: a file under .tolva/; owner: the text itself
    agents:
      reproduce-bug: { agent: codex }
      implement-plan: { agent: claude, model: opus }
    attempts:
      implement-plan: { bestOf: 2 } # or retry: N, or panel: [claude, codex]
    budget: { calls: 8, costUsd: 4 } # one work of the type, over all its calls
    diffLines: 300 # changed product lines one work may produce
```

| Key         | When both configs set it                     |
| ----------- | -------------------------------------------- |
| `guidance`  | The repository's file, then the owner's text |
| `agents`    | The owner's entry for a task kind wins       |
| `attempts`  | The owner's entry for a task kind wins       |
| `budget`    | Each value is the lower of the two           |
| `diffLines` | The lower of the two                         |

Work types: `feature-slice`, `signal-fix`, `bug-fix`, `refactor`, `dependency-update`
([work types](../concepts/work.md)). Task kinds include `implement-plan`, `reproduce-bug`,
`fix-signals`, `review`, `dependency-review`, `refute`, `judge-case`, and `judge-tradeoff`. `repo:doctor` warns about
an entry naming a work type or task kind no plugin registers.

Where the settings apply:

| Stage   | What a work type's settings change                                                              |
| ------- | ----------------------------------------------------------------------------------------------- |
| Build   | Every agent step of the planned issue's type, its budget, and `diffLines`                       |
| Improve | `signal-fix`: the agent and attempts of `fix-signals`, and the budget                           |
| Review  | The pull request's type: reviewer and refuter, a `panel` in `attempts.review`, guidance, budget |
| Verify  | The pull request's type: the `judge-case` and `judge-tradeoff` agents, guidance, and cost cap   |

## Budgets

```yaml
# ~/.config/tolva/config.yml
agents:
  budget:
    timeoutMs: 1200000 # per call; twenty minutes by default
    maxCostUsd: 2 # per call; none by default
    kinds:
      review: { timeoutMs: 600000 } # per task kind, over the general budget
    daily: # per repository and UTC day
      calls: 200
      costUsd: 20
      kinds:
        review: { costUsd: 5 } # per kind of work
scheduler:
  budget: { calls: 500, costUsd: 50 } # the daemon, per UTC day, over every repository
```

| Budget                    | Scope                       | When it is spent                                    |
| ------------------------- | --------------------------- | --------------------------------------------------- |
| `timeoutMs`, `maxCostUsd` | One call                    | The call ends as `failed` with the reason           |
| `agents.budget.daily`     | One repository, one UTC day | Calls are skipped or deferred until tomorrow        |
| `scheduler.budget`        | The machine, one UTC day    | The daemon admits no more model work today          |
| `recipes.<type>.budget`   | One work, all its attempts  | A step starts no call; further attempts are skipped |

A repository's `.tolva/config.yml` takes the same `agents.budget` and may only lower each value,
never raise it. Work held back by a budget is `limited`, retried on a later pass, and the daemon can
[notify you](notifications.md) when a daily budget is spent.

## Seeing the spend

```sh
tolva operate:log --kind agent/report --since 2026-12-01   # every call with its usage and cost
```

Each pull request tolva reviewed also shows the agents, calls, tokens, and cost in the review's
footer. All keys are in the [owner configuration reference](../reference/owner-config.md).
