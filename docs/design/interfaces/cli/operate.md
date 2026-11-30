# `operate` commands

Commands that run the others continuously and keep their record.

## `operate:daemon`

Scope `process`. Runs the loops from [architecture.md](../../structure/architecture.md) over the repositories in
the owner config, calling `stage:*` and `quality:*` commands with a global job limit.

```
tolva operate:daemon [--loops record,review,revise,land,learn,improve,decisions] [--jobs <n>]
                     [--interval <s>] [--poll <s>] [--health <port>] [--once]
```

Loops are `record`, `review`, `revise`, `land`, `learn`, `improve`, and `decisions`; `learn` and
`improve` open pull requests and `decisions` opens decision issues, so they run only when listed.
Each pass sweeps every repository (refreshes its clone, lists its open pull requests, and reads its
hold), lets the loops propose work items (`quality:record`, `stage:learn`, `stage:improve`, and
`repo:decisions` once per repository; review, revise, and land per open pull request), fills in
their facts and cost estimates from the run log, orders them with the
[scheduler](../../structure/scheduler.md)'s order, admits them, and runs them; `stage:improve` opens
nothing while the repository is at its WIP limit. The sweep runs every `--interval` seconds (default
300). Between sweeps the daemon polls each repository's forge every `--poll` seconds (default 60;
`0` turns polling off) for [event triggers](../../structure/scheduler.md#triggers), with conditional
requests, and runs a pass over only the subjects they name. One item runs per subject at
a time, and items of one subject keep the loop order (review, revise, land; record, learn, improve).
Land runs serially per repository; agent calls are limited to two per machine and one per agent
runner; `--jobs` (default 1) is the number of worktrees (revise, improve, learn) in use at once and
of repositories swept at once; forge-only items are not limited. On each pass the clone drops
worktrees a killed run left behind, so work restarts from GitHub state.

Output is JSON Lines: one envelope per command it runs, plus loop events. On stop it drains running
work before exiting. On start and then once a day it prunes the run log to counts past
`runLog.retentionDays` (owner config, default 90; [retention](../../structure/run-log.md#retention-and-privacy)).

`--health <port>` serves `GET /health` on 127.0.0.1: the passes, the last pass time, and the error
count, with status 503 once no pass has finished for three intervals. A user unit that runs the
daemon under systemd is in [`deploy/systemd/tolva.service`](../../../../deploy/systemd/tolva.service).

## `operate:serve`

Scope `process`. Serves the web UI and an HTTP API whose responses are the same envelopes the CLI
prints. Owner actions in the UI call the same commands.

```
tolva operate:serve [--port <n>]   # default 7879, on 127.0.0.1
```

Today the API is read-only: `GET /api/operate:log` takes the `operate:log` filters as query
parameters and returns its envelope. The page reads `command/run` events and shows each pull
request's latest command and outcome and the recent runs, refreshed every 30 seconds.

## `operate:log`

Scope `read`. Reads the run log.

```
tolva operate:log [--repo <owner/name>] [--since <date>] [--kind <kind>] [--subject pull/<n>]
                  [--command <name>] [--pr <n>] [--limit <n>]
```

The daemon appends a `command/run` event for every command it runs, with its envelope, and the
commands append their own typed events under the same run id, to a SQLite file at
`$TOLVA_RUN_LOG`, else `$XDG_STATE_HOME/tolva/runs.sqlite`, else
`~/.local/state/tolva/runs.sqlite` ([run log](../../structure/run-log.md)). `--pr <n>` is short for
`--subject pull/<n>`; `--command` keeps only `command/run` events of that command.

`result`: `events`, newest first, each the [event envelope](../../structure/run-log.md#event) with
its typed payload: commands and their envelopes, signal snapshots and indicator values, verdicts and
findings, decisions asked, answers to them and who resolved them (rule, agent, or person), and agent
usage.

## `operate:app`

Scope `forge`. Registers tolva's app on the forge, for forges that act as an app when one is
configured, and points the owner config at it. The [app guide](../../../guides/github-app.md) walks
through it for GitHub.

```
tolva operate:app [--org <org>] [--name <name>] [--code <code>] [--port <n>] [--forge <id>] [--dry-run]
```

It serves a page on 127.0.0.1 (`--port`, default any free port) and prints its address; the page
posts the forge's app manifest, built by the forge's `appSetup` ([providers](../providers.md#forgeprovider)):
the permissions tolva's writes need and no events, since tolva polls. The app belongs to `--org`, or
to the person signed in, and is named `--name`, else `tolva-<org or $USER>`. When the forge sends the
browser back with a code, tolva exchanges it for the app's id and private key, writes the key next to
the owner config as `<slug>.private-key.pem` with mode 0600, and sets the forge's section of the owner
config (`github.app.id` and `github.app.privateKeyPath`), keeping the rest of the file and its
comments. `--code` skips the page and exchanges a code obtained elsewhere. The key is never printed.

`--dry-run` prints the manifest and writes nothing. `result`: the forge, the app's id and slug, the
private key path, the owner config path, and the installation URL. `effects`: `register-app` and two
`write-file`.
