# Architecture

## Packages

```
packages/
  plugin   The public plugin contract, one contract per category
  core     Contracts and pure logic: model, signals, judgment, decisions, flow, outbound
  forge    The forge abstraction and normalized state
  agents   The agent-contract runtime behind one interface
  cli      Commands and the runtime that wires plugins together; the daemon and web server run in it
  plugins  Every concrete platform, CI, agent, reviewer, bot, ecosystem, report format, check, and recipe
action.yml The one-step gate action of the CI contract
actions/   The measure, verify, and record composite actions of the generated CI jobs
```

Dependencies point up the tree: `cli` depends on `core` and the abstractions; `core` depends on
nothing that touches the network or the file system directly; nothing outside `plugins` imports a
plugin. The full tree and its rules are in [layout](layout.md).

## Daemon

The daemon owns no logic of its own. Each of its loops proposes [work items](scheduler.md#work-item)
that one command does; the [scheduler](scheduler.md) orders and admits them.

| Loop        | Proposes                         | Calls                                             |
| ----------- | -------------------------------- | ------------------------------------------------- |
| `record`    | `record`, per repository         | `quality:measure`, then `quality:record --bundle` |
| `learn`     | `learn`, per repository          | `stage:learn`                                     |
| `improve`   | `improve`, per repository        | `stage:improve`                                   |
| `decisions` | `decision`, per repository       | `repo:decisions`                                  |
| `triage`    | `triage`, per repository         | `repo:triage`                                     |
| `build`     | `build-round`, `build-implement` | `stage:build` (a discussion round; `--implement`) |
| `promote`   | `promote`, per repository        | `feature:promote`                                 |
| `review`    | `review`, per open pull request  | `stage:review`                                    |
| `revise`    | `revise`, per open pull request  | `stage:revise`                                    |
| `land`      | `merge`, per open pull request   | `stage:land`, which updates, merges, or escalates |

`--loops` picks the loops; `record`, `review`, `revise`, and `land` run by default. Verify is not a
loop: `stage:verify --ci` runs in the repository's CI ([CI contract](../interfaces/ci-contract.md)),
and the loops read its `tolva/verify` status. Every item runs as one [reconcile](reconcile.md) pass:
read a snapshot, decide one action with a pure function in `core`, and apply it only if the
snapshot still holds.

It polls the forge, so it runs on a laptop behind NAT, and takes the forge's webhooks too where a
public endpoint exists ([triggers](scheduler.md#triggers)). Work is
serialized per subject, and per repository where invariants require it (merges), and bounded by the
scheduler's [resource limits](scheduler.md#concurrency-and-admission). It runs as a systemd user
unit (`deploy/systemd/`) or from the container image the root `Dockerfile` builds
([container guide](../../../site/src/content/docs/guides/container.md)); either way its state is the
owner config, the run log, and caches outside any repository, and credentials come from the
environment at run time.

## Execution

Agents run in isolated worktrees on the owner's machine. Runtime methods, which run the pull
request's code, run in CI, and on the owner's machine only when the owner config sets
`runtime.local`. Agents never hold the forge token; `forge` writes only from stage code
([LLM boundaries](llm.md)). Every step is a CLI operation with JSON input and output, so heavy or
environment-specific work can move to a self-hosted runner without changing commands.

## State

| State                                | Lives in                                           | Why                                                                                |
| ------------------------------------ | -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Stage of a change                    | Labels and the summary comment on the pull request | Visible, survives restarts, no extra storage                                       |
| Ideas, discussions, decisions        | Labeled issues ([issues](issues.md))               | Where people already look and answer                                               |
| Suppressed fingerprints              | `improve.ignore` in `.tolva/config.yml`            | Reviewed by the owner; cool-downs come from closed PRs and declines in the run log |
| Run log                              | Local database                                     | Append-only history for the web UI and trust decisions                             |
| Indicator history                    | Orphan branch `tolva/history` in the repository    | Drawdown and trend need the same history locally and in CI                         |
| Purpose, features, config, knowledge | `.tolva/` in the repository                        | Versioned with the code, reviewed like code                                        |

The local database is SQLite by default; it is a cache plus a log, and losing it loses history but
not correctness, because the current stage can be rebuilt from the forge.

## Web server

Read-mostly: repositories, pull requests with their verdicts and evidence, indicators, the import
graph, the scheduler, the run log, and pending decisions. Pages are rendered on the server from the
`--json` envelopes of the same commands ([`operate:serve`](../interfaces/cli/operate.md#operateserve)).
Writes are limited to owner decisions (approve, choose an approach, park) and call the same
operations as the CLI.
