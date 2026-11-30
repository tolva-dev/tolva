# Architecture

## Packages

```
packages/
  plugin   The public plugin contract, one contract per category
  core     Contracts and pure logic: model, signals, judgment, decisions, flow, outbound
  forge    The forge abstraction and normalized state
  agents   The agent-contract runtime behind one interface
  cli      Commands and the runtime that wires plugins together; the daemon and web server run in it
  plugins  Every concrete platform, CI, agent, reviewer, bot, ecosystem, report format, and check
actions/   Reusable GitHub Actions workflows for the CI contract
```

Dependencies point up the tree: `cli` depends on `core` and the abstractions; `core` depends on
nothing that touches the network or the file system directly; nothing outside `plugins` imports a
plugin. The full tree and its rules are in [layout](layout.md).

## Daemon

The daemon owns no logic of its own. It runs these loops:

| Loop      | Trigger                                      | Calls                                                                    |
| --------- | -------------------------------------------- | ------------------------------------------------------------------------ |
| Detect    | Schedule per repository, and after merges    | `quality:check`, then `stage:improve` while below WIP                    |
| Verify    | New pull request heads (polling)             | `stage:verify` on each new head                                          |
| Reconcile | Verdicts, check events, and a periodic sweep | `stage:land` on verified changes, `stage:revise` on failed external ones |
| Build     | Replies in planning discussions              | `stage:build` to take the next discussion round                          |

Verify, Reconcile, and Build follow the [reconcile](reconcile.md) shape: read a snapshot, decide one
action with a pure function in `core`, and apply it only if the snapshot still holds.

It polls GitHub instead of receiving webhooks, so it runs on a laptop behind NAT. Work is
serialized per repository where invariants require it (merges) and bounded globally by a job limit.
It runs as a systemd user unit (`deploy/systemd/`) or from the container image the root `Dockerfile`
builds ([container guide](../../guides/container.md)); either way its state is the owner config, the
run log, and caches outside any repository, and credentials come from the environment at run time.

## Execution

Agents and behavior verification run in isolated worktrees on the owner's machine. Agents never
hold the forge token; `forge` writes only from stage code ([LLM boundaries](llm.md)). Heavy or
environment-specific work can be routed to a self-hosted runner later without changing commands,
because every step is a CLI operation with JSON input and output.

## State

| State                                | Lives in                                           | Why                                                        |
| ------------------------------------ | -------------------------------------------------- | ---------------------------------------------------------- |
| Stage of a change                    | Labels and the summary comment on the pull request | Visible, survives restarts, no extra storage               |
| Ideas, discussions, decisions        | Labeled issues ([issues](issues.md))               | Where people already look and answer                       |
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
