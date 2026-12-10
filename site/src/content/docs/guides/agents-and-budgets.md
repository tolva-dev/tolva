---
title: Agents, models, and budgets
description: Pick the agent and model per task, run attempts, cap what model calls may spend per call, per day, per month, and per work, keep a flat-rate plan's rate limits in reserve, and see what calls cost or use.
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
    monthly: { costUsd: 300 } # per repository and UTC calendar month
scheduler:
  budget: # the daemon, over every repository
    calls: 500 # per UTC day
    costUsd: 50
    monthly: { costUsd: 800 } # per UTC calendar month
```

| Budget                     | Scope                       | When it is spent                                    |
| -------------------------- | --------------------------- | --------------------------------------------------- |
| `timeoutMs`, `maxCostUsd`  | One call                    | The call ends as `failed` with the reason           |
| `agents.budget.daily`      | One repository, one UTC day | Calls are skipped or deferred until tomorrow        |
| `agents.budget.monthly`    | One repository, one month   | The daemon admits no more model work there          |
| `scheduler.budget`         | The machine, one UTC day    | The daemon admits no more model work today          |
| `scheduler.budget.monthly` | The machine, one month      | The daemon admits no more model work this month     |
| `recipes.<type>.budget`    | One work, all its attempts  | A step starts no call; further attempts are skipped |

A repository's `.tolva/config.yml` takes the same `agents.budget` and may only lower each value,
never raise it. Work held back by a budget is `limited` with the reason (`monthly budget of $800 for
the machine spent`), retried on a later pass, and the daemon can [notify you](notifications.md)
when a daily or monthly budget is spent. `operate:status` shows today's spend against each daily
budget and this month's against each monthly one.

## Flat-rate plans

When Claude Code is logged in to a Claude plan (Pro, Max) or Codex to a ChatGPT plan (Plus, Pro),
calls cost nothing each: the plan limits use by rate-limit windows instead, such as a 5-hour
session window and a weekly one. tolva tells the two apart per call from what each CLI reports
(Claude Code's login type and its rate-limit events, Codex's plan and `rate_limits`), and records
the billing mode, the plan, and the windows after the call on every `agent/report`.

- **Metered calls** (an API key, Bedrock, Vertex) are priced in USD, and the USD budgets above
  count them.
- **Subscription calls** count their calls and tokens, never money, whatever list price the CLI
  quotes. The `calls` budgets still count them.

To keep part of a plan for yourself, set a ceiling per window in the owner config:

```yaml
# ~/.config/tolva/config.yml
agents:
  limits:
    subscription: { session: 80, weekly: 90 } # percent; also any other window an agent reports, such as weekly-opus
```

While a window an agent last reported is at or over its ceiling, the daemon starts no agent work
(`limited`, with the window's reset as `until`) and resumes once the window resets; work that calls
no model, such as landing, goes on. `operate:status` and the web UI's **Queue** page show each
window's utilization against its ceiling and when it resets.

## Seeing the spend

Every agent call records its agent, model, input and output tokens, cache reads and writes,
billing mode, and cost in the run log, as the runner's CLI reports them: Claude Code reports tokens
and cost, Codex reports tokens only, so its calls count no cost; a subscription call counts no cost
either way.

```sh
tolva operate:usage                          # the last 30 days
tolva operate:usage --repo o/r --since 2026-12-01
tolva operate:usage --subject pull/154 --json
tolva operate:log --kind agent/report --since 2026-12-01   # every call with its usage and cost
```

`operate:usage` sums calls, tokens, and cost, groups them by day, repository, stage, recipe,
subject, and model, and divides what Improve spent on metered calls by the improvements merged in
the window. With subscription calls it shows them apart from metered ones, in calls and tokens, and
lists each plan window: its utilization and reset, your ceiling, and tolva's share (its calls and
tokens in the window and how far utilization rose while it ran; your own use in between counts
too). The [web UI](web-ui.md)'s **Usage** page shows the same numbers with the cost per day, and a pull
request's page shows the usage recorded on it. Each pull request tolva reviewed also shows the
agents, calls, tokens, and cost in the review's footer. All keys are in the [owner configuration reference](../reference/owner-config.md).
