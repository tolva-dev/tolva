# Architecture

## Packages

```
packages/
  core     Signal, Task, Change, Verdict, Policy, run log, stage state machines
  modules  Built-in modules, one package per concern (license, metrics, unused, ...)
  agents   Adapters for coding agents (Claude Code, Codex, ...) behind one interface
  forge    GitHub access: pull requests, checks, labels, artifacts
  cli      Commands; the only entry point that wires the packages together
  daemon   Scheduler and reconcile loops that call cli operations
  web      Web UI and HTTP API over the run log and current state
actions/   Reusable GitHub Actions workflows for the CI contract
```

Dependencies point inward: `cli`, `daemon`, and `web` depend on `core`; `core` depends on nothing
that touches the network or the file system directly.

## Daemon

The daemon owns no logic of its own. It runs these loops:

| Loop      | Trigger                                      | Calls                                                                    |
| --------- | -------------------------------------------- | ------------------------------------------------------------------------ |
| Detect    | Schedule per repository, and after merges    | `quality:check`, then `stage:improve` while below WIP                    |
| Verify    | New pull request heads (polling)             | `stage:verify` on each new head                                          |
| Reconcile | Verdicts, check events, and a periodic sweep | `stage:land` on verified changes, `stage:revise` on failed external ones |
| Build     | Replies in planning discussions              | `stage:build` to take the next discussion round                          |

It polls GitHub instead of receiving webhooks, so it runs on a laptop behind NAT. Work is
serialized per repository where invariants require it (merges) and bounded globally by a job limit.

## Execution

Agents and behavior verification run in isolated worktrees on the owner's machine. Heavy or
environment-specific work can be routed to a self-hosted runner later without changing commands,
because every step is a CLI operation with JSON input and output.

## State

| State                                | Lives in                                           | Why                                                        |
| ------------------------------------ | -------------------------------------------------- | ---------------------------------------------------------- |
| Stage of a change                    | Labels and the summary comment on the pull request | Visible, survives restarts, no extra storage               |
| Suppressed fingerprints              | `improve.ignore` in `.tolva/config.yml`            | Reviewed by the owner; cool-downs come from closed PRs     |
| Run log                              | Local database                                     | Append-only history for the web UI and trust decisions     |
| Indicator history                    | Orphan branch `tolva/history` in the repository    | Drawdown and trend need the same history locally and in CI |
| Purpose, features, config, knowledge | `.tolva/` in the repository                        | Versioned with the code, reviewed like code                |

The local database is SQLite by default; it is a cache plus a log, and losing it loses history but
not correctness, because the current stage can be rebuilt from GitHub.

## Web server

Read-mostly: repositories, open changes by stage, signals, the run log, and pending decisions.
Writes are limited to owner decisions (approve, choose an approach, park) and call the same
operations as the CLI.
