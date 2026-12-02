---
title: Running the daemon
description: List your repositories in the owner config and run operate:daemon to review, revise, and land continuously.
sidebar:
  order: 7
---

Every stage is a CLI command you can run by hand. The daemon, `tolva operate:daemon`, runs them for
you across your repositories, with admission, budgets, and notifications. Nothing is possible only
through the daemon.

## Commands one at a time

```sh
tolva check           # measure quality and list signals
tolva improve         # open one pull request for the most pressing signals
tolva review <pr>     # model review of a pull request the gate passed
tolva land <pr>       # merge a verified pull request under the land rules
```

## List your repositories

```yaml
# ~/.config/tolva/config.yml
repositories:
  - acme/api
  - acme/web
```

The daemon keeps its own clone of each under `~/.cache/tolva/clones` (or `$XDG_CACHE_HOME`) and
works from GitHub state, so a killed run restarts cleanly.

## Start it

```sh
tolva operate:daemon --dry-run --once   # one pass, writing nothing
tolva operate:daemon                    # run until stopped
```

Each pass refreshes every clone, lists its open pull requests, lets the loops propose work, orders
it, admits what the limits allow, and runs it. It sweeps every 300 seconds (`--interval`) and polls
for changes every 60 seconds in between (`--poll`). On stop it lets running work finish.

A systemd user unit is in
[deploy/systemd/tolva.service](https://github.com/tolva-dev/tolva/blob/main/deploy/systemd/tolva.service).
`--health <port>` serves `GET /health` on 127.0.0.1 for monitoring.

## Loops

Without `--loops`, the daemon runs `record`, `review`, `revise`, and `land`: it records quality,
reviews pull requests the gate passed, repairs what it may, and lands what your land rules allow.
The loops that open pull requests or issues, or call models on their own initiative, run only when
listed:

```sh
tolva operate:daemon --loops record,review,revise,land,improve,learn,decisions,triage,build,cases,promote
```

| Loop        | What it does                                                                                   |
| ----------- | ---------------------------------------------------------------------------------------------- |
| `record`    | Records indicator values and pull request outcomes for the default branch                      |
| `review`    | `stage:review` on every open pull request head the gate passed                                 |
| `revise`    | `stage:revise`: repairs failing checks and conflicts where tolva may push; asks bots to rebase |
| `land`      | `stage:land`: updates and merges verified pull requests, one at a time per repository          |
| `improve`   | `stage:improve`: opens one pull request for the most pressing signals, under the WIP limit     |
| `learn`     | `stage:learn`: proposes ignore entries for Improve pull requests you closed unmerged           |
| `decisions` | `repo:decisions`: asks decisions that have no pull request to hang on, in issues               |
| `triage`    | `repo:triage`: triages `tolva:idea` issues and applies your answers on them                    |
| `build`     | `stage:build`: discussion rounds, planning, and implementation of approved ideas               |
| `cases`     | `feature:cases --pr`: proposes claim cases for the features a pull request touches             |
| `promote`   | `feature:promote`: proposes `goal` features whose claims keep passing as `invariant`           |

Start with the defaults and add `improve` once the reviews and land rules look right. Build needs
`triage` and `build` together: an idea is triaged first, and you move it on with `/tolva discuss`.

## Land rules

The `land` loop merges nothing until a land rule allows it; without one it only reports that a
change is ready. A typical start:

```yaml
# .tolva/config.yml on the default branch
land:
  - match: { origin: dependency, update: [patch, minor] }
    action: merge
```

See [verdict and land rules](../guides/verdict-and-land-rules.md).

## Limits and budgets

| Limit                      | Default                          | Set by                                    |
| -------------------------- | -------------------------------- | ----------------------------------------- |
| Agent calls at once        | 2 per machine, 1 per runner      | Fixed                                     |
| Worktrees at once          | 1                                | `--jobs`                                  |
| Merges at once             | 1 per repository                 | Fixed (the merge train)                   |
| Open Improve pull requests | 2                                | `improve.wip` in the repository config    |
| Open Build implementations | 1                                | `build.wip` in the repository config      |
| Model time and cost        | 20 minutes per call, no cost cap | `agents.budget` in the owner config       |
| Model calls per day        | none                             | `agents.budget.daily`, `scheduler.budget` |

Work held back by a limit is `limited`, not an error, and is retried on the next pass. Setting
budgets is covered in [agents, models, and budgets](../guides/agents-and-budgets.md).

## Stopping tolva

Open an issue labeled `tolva:hold` in a repository. Every write that changes code, branches, or
history stops (merges, pushes, Improve, Build implementations) until the issue is closed or the
label removed; reports, labels, and comments continue. No restart or config change is needed.

## Hearing from it

The daemon can tell you when something waits for you, by webhook or Slack:
[notifications](../guides/notifications.md). The [web UI](../guides/web-ui.md) shows the same state
and lets you answer decisions.
