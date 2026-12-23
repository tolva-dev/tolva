# `operate` commands

Commands that run the others continuously and keep their record.

## `operate:daemon`

Scope `process`. Runs the loops from [architecture.md](../../structure/architecture.md) over the repositories in
the owner config, calling `stage:*` and `quality:*` commands with a global job limit.
A `repositories` entry is an `owner/name`, cloned from the first forge that clones by slug (GitHub),
or a remote URL a registered forge recognizes (`git@gitlab.com:group/sub/project.git`,
`git@bitbucket.org:workspace/repo.git`), cloned as written, so a GitLab or Bitbucket repository is
cloned from its own host; either is keyed by its path
(`group/sub/project`) in the run log, the clones directory, and `operate:status`. A URL carrying a
password is refused: git's credential helper holds credentials.

```
tolva operate:daemon [--loops record,review,revise,land,learn,improve,decisions,triage,build,cases,promote,release]
                     [--jobs <n>]
                     [--interval <s>] [--poll <s>] [--webhook <[host:]port>] [--health <port>] [--once]
                     [--self-update]
tolva operate:daemon --drain
tolva operate:daemon --install-service [--env-file <path>] [--dry-run] [daemon options]
```

Loops are `record`, `review`, `revise`, `land`, `learn`, `improve`, `decisions`, `triage`, `build`,
`cases`, `promote`, and `release`; `learn` and `improve` open pull requests, `decisions` opens decision issues,
`triage` asks a model about ideas and applies the owners' answers on them, `build` takes Build
discussion rounds, `cases` proposes drafted claim cases for the features each pull request touches
([`feature:cases --pr`](feature.md#featurecases)), and `promote` proposes `goal` features whose claims keep passing as `invariant`
([`feature:promote`](feature.md#featurepromote)), and `release` proposes release candidates and
tags merged ones ([`stage:release`](stage.md#stagerelease-alias-release)), so they run only when listed; without `--loops`
the daemon runs `record`, `review`, `revise`, and `land`.
Each pass sweeps every repository (refreshes its clone, lists its open pull requests, and reads its
hold), lets the loops propose work items (`quality:record`, `stage:learn`, `stage:improve`, and
`repo:decisions` once per repository, `repo:triage` once per repository while an idea is untriaged or
a person's `/tolva` command on an issue waits, `stage:build` once per repository while an idea in
discussion is due a round, `feature:promote` once per repository and after each merge,
`stage:release` once per repository while the default branch's `release:` thresholds call a release
due or a merged candidate waits for its tag, and after each merge; review,
revise, and land per open pull request, and `feature:cases --pr` once per head while claims have no
case), fills in
their facts and cost estimates from the run log, orders them with the
[scheduler](../../structure/scheduler.md)'s order, admits them, and runs them; `stage:improve` opens
nothing while the repository is at its WIP limit. The sweep runs every `--interval` seconds (default
300). Between sweeps the daemon polls each repository's forge every `--poll` seconds (default 60;
`0` turns polling off) for [event triggers](../../structure/scheduler.md#triggers), with conditional
requests, and runs a pass over only the subjects they name. `--webhook <[host:]port>` also takes
the forges' webhook deliveries there (127.0.0.1 unless a host is named; put a TLS proxy or tunnel in
front), checked against each forge's configured secret, as the same
[triggers](../../structure/scheduler.md#triggers). One item runs per subject at
a time, and items of one subject keep the loop order (review, revise, land; record, learn, improve).
Land runs serially per repository; agent calls are limited to two per machine and one per agent
runner; `--jobs` (default 1) is the number of worktrees (revise, improve, learn, Build implementation, claim cases) in use at once and
of repositories swept at once; forge-only items are not limited. Every item is admitted against
the forge [quota](../../structure/scheduler.md#forge-quota) of its repository's credential: below
the owner's `scheduler.quota.reserve` (default 0.1) only merge-ready, unblocking, and people-waiting
items start, and an exhausted quota pauses the credential's repositories until it resets, each a
`limited` line and a `work/limited` event with reason `quota` and `until`. An item still running past
its kind's deadline (`scheduler.deadlines`, minutes; two hours for agent and worktree kinds, else
half an hour) is reported as `stuck` and a `work/stuck` event, and no longer waited for, while its
subject and resources stay reserved until it settles
([stuck work](../../structure/scheduler.md#stuck-work)). On each pass the clone drops the worktrees
a crashed run left behind: tolva's temporary checkouts whose owner process (`owner.pid` beside them)
is gone, and missing directories; never a live run's, a stuck item's included, nor other checkouts.
Work restarts from GitHub state.

The record item first runs `quality:measure` in the clone, into `.git/tolva-measure`, and then
`quality:record --bundle` from it, so the daemon measures through the same producers and bundle as
the CI record job ([CI contract](../ci-contract.md#the-measurement-bundle)); when the measure step
fails, `quality:record` measures by itself as before. The record item runs `quality:record --runtime` when the repository sets `record.runtime: true` in
its config on the default branch (a pull request cannot turn it on for itself) and the owner config
does not veto it with `runtime.record: false`; it then runs the claim cases and smoke checks of the
default-branch commit it records, whose `claim/result` events `feature:promote` and
`operate:features` read ([runtime trust](../../stages/verify/runtime.md#trust)). A commit already
recorded with its runtime results is skipped, and the item's cost estimate is the median of the
earlier record runs that ran them.

```yaml
# .tolva/config.yml on the default branch
record:
  runtime: true # the record loop passes --runtime

# ~/.config/tolva/config.yml
runtime:
  record: false # veto: never run merged code from the record loop on this machine
```

Output is JSON Lines: one envelope per command it runs, plus loop events. On SIGTERM or SIGINT it
drains: it starts no new item, lets the running ones finish (or pass their deadlines), writes its
status as `stopped`, and exits; stuck items that have not settled are listed in a `stopped` line and
in `result.stuck`, and end with the process. A second signal ends it at once.

```
tolva operate:daemon --drain [--timeout <s>]   # default 10800
```

`--drain` does this to the daemon already running on the machine: it sends SIGTERM to the pid in the
status file and waits until that process has exited or `--timeout` passes (`result.drained`: the
`pid`, null when none was running, `waitedMs`, `exited`, and `stuck`, the stuck items the daemon left,
plus the running ones when the wait timed out; exit code 1 on a timeout). Under systemd,
`systemctl --user stop` sends the same SIGTERM, and `TimeoutStopSec` bounds the wait.

`--self-update` (opt-in) keeps the daemon on current code. Before a sweep, at most every 15
minutes, it looks for newer code of its own: run from a git checkout whose `origin` is one of the
configured repositories (tolva on tolva), it fetches and compares HEAD with the default branch;
run from an installed package, it asks the registries the ecosystems name for a later stable
release (through the release cache, so within a day). A checkout with local changes or commits of
its own is left alone, logged once as an `update` line with `skipped`. When there is newer code
the daemon logs an `update` line, shows `updating` in its status, and drains as on SIGTERM: never
mid-run. Once drained it moves the checkout to the new commit (a fast-forward, or a detached
checkout moved) and runs the new commit's `daemon.rebuild` steps whose globs match a changed path
(tolva's own: `pnpm install` for manifests and the lockfile, `cargo install` of the engine for
`crates/`), or installs the release with the registry's install command (npm: `npm install
--global`). It then starts again on the new code: under a supervisor it exits with code 75 for the
supervisor to restart it; without one it starts its successor, detached, on the same output, and
exits. A step that fails moves the checkout back, reruns the steps, and the daemon restarts on the
old code; that commit or version is not tried again (the `daemon/exit` event records it as
`failed`). `--once` never updates. The steps run the repository's own commands from its default branch, as the daemon is about
to run that commit's code anyway; `--self-update` is the owner's opt-in to both.

```yaml
# .tolva/config.yml of the repository the daemon runs from
daemon:
  rebuild:
    - when: [pnpm-lock.yaml, '**/package.json']
      run: pnpm install --frozen-lockfile
    - when: ['crates/**', Cargo.lock]
      run: cargo install --locked --path crates/tolva-metrics
```

`--install-service` writes a user service that runs this invocation of the daemon (its options,
the Node.js binary and script it was started with, and its working directory) and restarts it when
it fails: a systemd user unit (`~/.config/systemd/user/tolva.service`, `Restart=on-failure`) on
Linux and WSL, a launchd agent (`~/Library/LaunchAgents/dev.tolva.daemon.plist`, `KeepAlive` on an
unclean exit) on macOS. The unit carries the PATH and tolva's own location variables
(`XDG_*_HOME`, `TOLVA_CONFIG`, `TOLVA_TMP`, `TOLVA_DAEMON_STATUS`) and never a secret: tokens go
in the owner's environment file (`--env-file`, default `~/.config/tolva/env`, `KEY=value` lines),
which systemd reads as `EnvironmentFile` and launchd through `sh` before the daemon starts. tolva
never writes that file; it says to create it, or to `chmod 600` one others can read. It prints the
commands that enable the service (`systemctl --user enable --now tolva.service`,
`loginctl enable-linger`, or `launchctl bootstrap`), after `--drain` when a daemon already runs,
and runs none of them; `--dry-run` shows the unit and writes nothing.

Every daemon records a `daemon/exit` event and an `exit` line as it ends, with the reason:
`signal` (and which), `once`, `update`, or `error` for an error nothing caught, after which it
notifies and exits 1. A daemon that died without one (killed, the out-of-memory killer, a Node.js
heap abort, a machine that stopped: these look alike) is found by the next daemon at start, from
the status it left, and recorded as `crashed` with its last heartbeat. `error` and `crashed` go to
the owner's notification channels ([notifications](../decisions.md#notifications)).

On start and then once a day it prunes the run log to counts past
`runLog.retentionDays` (owner config, default 90; [retention](../../structure/run-log.md#retention-and-privacy)).
Before every sweep it removes the temp run directories of processes that are gone, and on its first
sweep and then hourly, also between sweeps when a pass runs long, it keeps every store to the
owner's `storage` budgets as
[`operate:prune`](#operateprune) does, logging a `storage` line and recording `storage/pruned`
when something went ([storage](../../structure/scheduler.md#storage)).

After every pass it sends the owner's `notifications.channels` (owner config only) what newly waits
for a person: decisions asked, `tolva:needs-human` escalations, learn pull requests, and spent daily
budgets, once per item and channel, one message each or a daily digest, never in quiet hours
([notifications](../decisions.md#notifications)). A channel naming an unregistered notifier stops
the daemon at start; a failed send is an `error` line and is retried on later passes.

The daemon writes its status to `$TOLVA_DAEMON_STATUS`, else `$XDG_STATE_HOME/tolva/daemon.json`
(`~/.local/state/tolva/daemon.json`), on every change and every 30 seconds as a heartbeat; it is
what [`operate:status`](#operatestatus) reads. `--health <port>` serves `GET /health` on 127.0.0.1:
the passes, the last pass time, and the error count, with status 503 once no pass has finished for
three intervals; and `GET /status`, the full status. A user unit that runs the
daemon under systemd is in [`deploy/systemd/tolva.service`](../../../../deploy/systemd/tolva.service),
and the [container guide](../../../../site/src/content/docs/guides/container.md) runs it from the
image the repository's `Dockerfile` builds.

## `operate:serve`

Scope `process`. Serves the web UI and an HTTP API whose responses are the same envelopes the CLI
prints. Owner actions in the UI call the same commands.

```
tolva operate:serve [--port <n>] [--host <address>]   # default 7879 on 127.0.0.1
```

`GET /api/operate:log`, `/api/operate:rates`, `/api/operate:usage`, `/api/operate:indicators`,
`/api/operate:features`, `/api/operate:decisions`, `/api/operate:status`, and [`/api/quality:tradeoff`](quality.md#qualitytradeoff) take those
commands' options as query parameters and return their envelopes.

### Pages

Every page is rendered on the server from the same envelopes, by invoking the commands with
`--json`; it loads only `/assets/app.css` and `/assets/app.js` from the server and nothing from
elsewhere, and reads without the script (which only switches the theme, remembers a collapsed
sidebar, answers decisions, and refreshes). `?repo=owner/name` (or `group/sub/name`) picks the
repository; any other value is refused with a note.

A left sidebar groups the pages by scope: **Overall** (every repository), **Repository** (the chosen
one; its links carry `?repo`, and without one they cover every repository), and **tolva settings**
(this machine). A checkbox toggles it without the script: on a wide screen it collapses the sidebar,
and at phone width the sidebar is a drawer over the page. Each page starts with a head (scope,
title, one line on what it shows), then its summary (status or totals), then the detail.

The repository selector heads the Repository group and lists every repository the run log names,
grouped under its owner (org, user, or group path), each with its open work (pull requests run on in
the last 14 days with no recorded outcome), the decisions asked and not resolved since, and its
latest verdict or else its latest command, all read from the run log without asking the forge.
Without the script it is a list of links and a field that takes any `owner/name`; the script filters
the list as you type, moves through it with the arrow keys, opens the one match on Enter, and closes
it on Escape. A choice stays on the page of the Repository group, and opens the repository's
overview from any other page.

| Group          | Path                   | Shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overall        | `/`                    | Without a repository: the totals (repositories, open pull requests, decisions waiting, last run), each repository with its open work, waiting decisions, latest verdict, and latest command, the decisions waiting across them, and [what waits for you](#waiting-for-you) across them                                                                                                                                                                                                                                                                                                                                                                 |
| Overall        | `/queue`               | From `operate:status`, when this build has that command: counts of running, waiting, stuck, and held-back items, then each list with why; then the `work/limited` events of the run log                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Overall        | `/usage`               | `?range=30\|90` (default 30 days): [`operate:usage`](#operateusage) as totals (cost, calls, input, cached input, and output tokens, cost per merged improvement) for metered calls and calls and tokens for subscription calls, apart when both ran, the cost per day as bars while any call was metered, the subscription windows (utilization against the ceiling, reset, tolva's calls, tokens, and rise), and the top consumers by repository, stage, recipe, model, and subject (linked to its page)                                                                                                                                              |
| Repository     | `/`                    | With a repository: status (`repo:status` in its clone: purpose, features, recorded commit), [what waits for you](#waiting-for-you), open work (open decisions, each pull request's latest command and verdict), the trade-off net and trend (`quality:tradeoff` in the clone), the aspects `repo:status` reports, and hotspots                                                                                                                                                                                                                                                                                                                         |
| Repository     | `/pulls`               | Every pull request and issue a command ran on, from the run log: open pull requests (no `pull/outcome` yet), issues, and settled pull requests, each with its state, newest verdict, newest command and outcome, runs, and last run                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Repository     | `/log`                 | The run log explorer: `repo`, `kind`, `subject`, `command`, `since`, and `limit` filters passed on to `operate:log`, each event with a one-line summary and its payload                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Repository     | `/jobs`                | `?range=30\|7\|90` (default 30 days): job analytics from the `command/run` events (up to the newest 20000): runs, error share, median and p90 duration, runs per day with their errors, and per command the runs by outcome (ok, negative, error, waiting), error rate, and median and p90 duration; then [`operate:rates`](#operaterates) per repository, origin, and rule                                                                                                                                                                                                                                                                            |
| Repository     | `/decisions`           | The [decisions waiting for the owner](#operatedecisions), one card each with a submit button per option of its topic, a labelled argument field when an option takes one, and an optional reason; then [what waits for you](#waiting-for-you)                                                                                                                                                                                                                                                                                                                                                                                                          |
| Repository     | `/indicators`          | `?range=30\|90\|365\|all` (default 90 days): each indicator series charted as inline SVG with its high-water mark (dashed) and a marker on the last value and on every value judged `dip` (square), `near` (triangle), or `breach` (cross), the latest value, best, drawdown, and trend as text, and every point in a table, grouped by category (tests and coverage, complexity, duplication, architecture, dependencies, security, docs and community, API and types, size, performance, CI and tooling, features, other) from the indicator id, each category collapsible with its breach, near, and worsening counts and open when any is non-zero |
| Repository     | `/tradeoff`            | `quality:tradeoff` in the clone when this build has it, else the aspects `repo:status` reports: the net and its trend charted, each aspect's score, who paid for whom, and the last merges' nets                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Repository     | `/graph`               | The `graph/*` indicators over time; with `?measure=1` (the page's button) the import cycles, read from the signals of `quality:check architecture` run in the clone with nothing recorded, each drawn as a ring of its files and listed                                                                                                                                                                                                                                                                                                                                                                                                                |
| Repository     | `/settings/repository` | The repository's `.tolva/config.yml` on its clone's default branch (`origin/HEAD`), the config the daemon works under, read-only: each top-level setting as a card of dotted paths and values, and what is wrong with the file                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Repository     | `/pull`                | `?repo&number`: the newest verdict per status on the newest judged head, its findings grouped by effect (block, decide, inform), the `tradeoff/result` table (deltas, offsets, requirements, intent), the `recipe/result` steps and evidence, the head's `claim/result`, `smoke/result`, and `differential/result` with links to their recordings, the open decision on it, its model usage by stage, and every command run                                                                                                                                                                                                                            |
| tolva settings | `/settings`            | The owner config as the server loaded it, read-only, with its path and what is wrong with it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| tolva settings | `/settings/agents`     | The agent order, the environment variables passed (names only), whether guidance is set, the subscription windows the agents report, and `agents.limits`, `agents.budget`, and the owner's `recipes`                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| tolva settings | `/settings/limits`     | From `operate:status`: each model budget's spend this period against its limit and the subscription windows; then the owner's `scheduler`, `agents.budget`, and `writes`                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| tolva settings | `/settings/storage`    | Each store on this machine (its path, size, and limit, as `repo:doctor` measures them), the total on disk, the last `storage/pruned`, and the owner's `storage` and `runLog`                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| tolva settings | `/settings/daemon`     | From `operate:status`: the daemon's state, passes, last pass, heartbeat, errors, process, loops, and each forge credential's quota left                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

Config pages never show a secret: a field named like a token, secret, password, credential, private
key, API key, or webhook shows a mask (a `...Path` or `...File` naming where one is kept does not),
every URL is cut to its scheme and host, and a notifier channel shows only its `notifier` and
`name`.

Pull request and issue numbers, commits (heads, verdict heads, recorded commits, indicator
points), and files (finding evidence at its line, recipe evidence, hotspots) carry a small `↗` link
to the forge, after the in-app link, opening in a new tab with `rel="noopener noreferrer"`; the
pull request page also says `Open on <forge>`. The URLs are filled from the forge's
[`ForgeSite` templates](../providers.md) for the repository's remote (its daemon clone's origin,
the working directory's, or its owner-config `repositories` entry) without asking the forge; a
repository whose remote no registered forge recognizes gets no forge links.

All text from the run log, the forge, and runs is escaped; outside links are kept only when they are
`http` or `https`. Status words are always written out, colour only repeats them. Pages send a
`Content-Security-Policy` that allows only the server's own script and stylesheet (`default-src
'none'`, no inline script, `frame-ancestors 'none'`). A request another site makes the browser send
without showing it (`Sec-Fetch-Site` cross-site or same-site and a destination other than a
document, such as an image tag) is refused (403), so another site cannot make the server read the
forge or measure; `?measure=1` runs only for a request from the server's own pages or the address
bar. `/recordings/<path>` serves the [recordings directory](../../stages/verify/runtime.md#recordings)
read-only: a directory as a listing, `.txt`, `.json`, `.log` as plain text, images as images, any
other file as a download, all sandboxed; a path that leaves the directory (`..`, an encoded
separator, a link pointing elsewhere) is not found.

### Owner actions

The one write is `POST /api/stage:decide` with a JSON body
`{ repo, number, verb, argument?, reason? }`. It invokes
[`stage:decide`](stage.md) `--json -- <number> <verb> [argument] [reason…]` in the
daemon's clone of `repo` (or the working directory when it is that repository) and returns its
envelope, so the answer is posted as the person exactly as `tolva decide` posts it, `stage:decide`
refuses when only the App credential is configured, and `--dry-run` on `operate:serve` is passed on
(nothing is posted). The status is 400 when `stage:decide` fails, else 200 with its envelope; the
UI has no logic of its own.

A local website must not be able to answer for the owner, so an action is refused (403) unless all
of these hold:

| Check  | Rule                                                                                                 |
| ------ | ---------------------------------------------------------------------------------------------------- |
| Host   | On loopback, the `Host` header is `127.0.0.1`, `localhost`, or `[::1]` with the port (DNS rebinding) |
| Origin | `Origin` is present and is `http://` plus the `Host` header                                          |
| Token  | `x-tolva-token` is the action token                                                                  |
| Body   | `content-type: application/json` (else 415), at most 16 KiB, no unknown fields                       |

The Host check applies to every request on loopback, reads included. The action token is
`serve.token` from the owner config, else 32 random bytes made per process; it is printed on startup
(the configured one is named, not printed) and embedded in the page served on loopback. The server
sends no CORS headers, so another origin can neither read the page nor send the token header.

Bound to any other address (`--host 0.0.0.0`), actions are off unless the owner config sets both
`serve.remoteActions: true` and `serve.token`; the page then never carries the token and asks for it
instead. Reads are not protected there, so bind elsewhere only on a network you trust.

```yaml
# ~/.config/tolva/config.yml
serve:
  token: … # at least 32 characters; fixed instead of random per process
  remoteActions: true # allow actions when bound to a non-loopback address (needs token)
```

## `operate:status`

Scope `read`. What the daemon on this machine is doing: its loops, queue, running items, last pass,
forge quotas, subscription windows against their ceilings, today's and this month's budgets, the
disk tolva uses, and the pull requests waiting for a person.

```
tolva operate:status
```

It reads the status file the daemon writes ([`operate:daemon`](#operatedaemon)) and the run log. The
daemon is `alive` while its status is not `stopped`, its heartbeat is at most 90 seconds old, and its
pid runs. The web UI reads the same envelope from `GET /api/operate:status`.

`result`:

- `daemon`: null when no daemon has run here, else `pid`, `alive`, `state` (`running`, `draining`,
  `stopped`), `startedAt`, `heartbeatAt`, `loops`, `jobs`, `intervalMs`, `pollMs`, `passes`,
  `lastPassAt`, `errors`; `queue` (the current pass's items not started yet) and `running` and
  `stuck` items, `supervisor` (`systemd`, `launchd`, or null when nothing restarts it) and, while a
  self-update drains, `updating` (the commit or version); each item with `repo`, `kind`, `subject`, `version`, and for running and stuck ones
  `startedAt` and `deadlineAt`; `limited` items with their `reason` (and `until` for `quota` and a
  subscription window at its ceiling); and
  `quotas`, one per forge credential: `key`, `limit`, `remaining`, `resetAt`, `observedAt`.
- `subscription`: each agent's plan windows against the owner's ceilings, as
  [`operate:usage`](#operateusage) gives `rateLimits`.
- `budgets`: model spend (`calls`, and `costUsd` of metered calls) against its limit (null without one), each row with
  its `period`: `day` rows for the machine's `scheduler.budget` first, then each configured
  repository's `agents.budget.daily`; then `month` rows for `scheduler.budget.monthly` and each
  repository's `agents.budget.monthly`, where the owner set one.
- `storage`: `stores`, one per store (`tools`, `releases`, `recordings`, `clones`, `runLog`,
  `temp`) with its `path`, `bytes`, and `maxBytes` (null without a size limit); and `lastPrune`,
  the latest `storage/pruned` event's `at`, `by`, and per-store `removed` and `bytes`, or null.
- `waiting`: [what waits for you](#waiting-for-you), each with `repo`, `number`, `reason`,
  `detail`, `action`, `head`, and `since`, oldest first.

### Waiting for you

Every open pull request that needs a person, read from the run log alone with no forge call: the
newest `stage:land`, `stage:review`, and `stage:revise` results (their `command/run` envelopes) per
pull request, about its newest head. One without a `pull/outcome` and not merged, closed, settled,
rejected, a draft, or held is listed under the first reason that applies:

| Reason        | When                                                                                                     | What to do                                                     |
| ------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `decision`    | Land waits on `needs a decision`, or `stage:review` returned `needs-decision`                            | Answer it on the Decisions page or with `tolva stage:decide`   |
| `needs-human` | Land saw the `tolva:needs-human` label                                                                   | Read tolva's comment, fix what it names, then remove the label |
| `conflict`    | Revise could not resolve a conflict, or tolva's own pull request conflicts and no Revise ran on the head | Merge the base, resolve the conflicts, and push                |
| `manual`      | Land's step is `manual`: no land rule allows tolva to merge it                                           | Review and merge it, or add a land rule                        |
| `stale`       | The head has not changed for 3 days or more                                                              | See why nothing moved it: push a fix, merge it, or close it    |

Land's result carries the pull request's `origin` and `labels` for this. `operate:status` prints
them grouped by reason; the web UI shows one table per reason on the Decisions page and the
overview, each pull request with its forge link.

## `operate:prune`

Scope `worktree`. Keeps every store on this machine to the owner's `storage` budgets now, as each
daemon sweep does ([storage](../../structure/scheduler.md#storage)).

```
tolva operate:prune [--dry-run] [--json]
```

It removes tool cache and release cache entries and recordings older than their store's
`maxAgeDays`, then, once a store is over `maxSizeMb`, the least recently written ones until it is
at 90% of it, so it stays under the limit between prunes; the clones of
repositories no longer in `repositories` (unless `storage.clones.keepUnlisted`, and never with no
repositories configured); and temp run directories whose process is gone or that were untouched
for `storage.temp.maxAgeHours`. `--dry-run` lists what would go and removes nothing. When it
removed something it records a `storage/pruned` event in the run log.

```yaml
# ~/.config/tolva/config.yml
storage:
  tools: { maxSizeMb: 2048, maxAgeDays: 14 }
  releases: { maxAgeDays: 7 }
  recordings: { maxSizeMb: 1024 }
  clones: { keepUnlisted: false }
  temp: { maxAgeHours: 12 }
```

`result`: `dryRun` and `stores`, one per store (`tools`, `releases`, `recordings`, `clones`,
`temp`) with the `removed` paths (or those that would be) and their `bytes`.

## `operate:decisions`

Scope `read`. The decisions that wait for the owner.

```
tolva operate:decisions [--repo <owner/name>]
```

It reads `decision/asked` and `decision/resolved` from the run log and keeps each decision (per
repository and decision id, latest asking) not resolved after it was last asked: verdicts that need
a decision on pull requests and decision issues. Then it checks each on the forge with the same
reading `stage:decide` does, through the daemon's clone of its repository: a closed subject, a
verdict asked for a head that is no longer the pull request's, or a decision an answer has already
resolved is dropped. One the forge could not be read for (no clone, offline) is kept as
`unchecked` with a `note`.

`result`: `decisions`, newest first, each with `repo`, `number` (what `stage:decide` takes),
`topic`, `about`, `where`, `question`, `version`, `askedAt`, `default`, `live` (`open` or
`unchecked`), and `choices`: the topic's options as `verb`, `argument` (whether the first word after
the verb is its argument), and `summary`.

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

## `operate:rates`

Scope `read`. How often pull requests merge, get reverted, or need a person, per repository, origin
(`build`, `improve`, `learn`, `dependency`, `human`), and rule, from the run log: the numbers a
[trust level](../../model/learning.md#trust) proposal quotes.

```
tolva operate:rates [--repo <owner/name>] [--since <date>]   # default: the last 90 days
```

Each pull request counts once per column:

| Column     | Counted from                                                                         |
| ---------- | ------------------------------------------------------------------------------------ |
| `opened`   | applied `pull-open` writes of `stage:improve` (Improve rows only)                    |
| `merged`   | `pull/outcome` `merged`                                                              |
| `closed`   | `pull/outcome` `closed`: closed unmerged                                             |
| `reverted` | `pull/outcome` `reverted`: a later default-branch commit or pull request reverted it |
| `judged`   | `verdict` events                                                                     |
| `asked`    | `decision/asked` on the `verdict` topic: the verdict needed a person                 |
| `accepted` | valid `decision/answered` `accept` on the `verdict` topic                            |
| `rejected` | valid `decision/answered` `reject` on the `verdict` topic                            |

Rates are `mergeRate` = merged / (merged + closed), `revertRate` = reverted / merged,
`overrideRate` = pull requests accepted or rejected by a person / judged, and `acceptRate` =
accepted / asked (how often a decide ends in accept); each is null without a denominator. A
`pull/outcome` is in the window by when it happened on the forge, the other events by when they were
recorded. A pull request nothing in the log names the origin of is `unknown`. The outcomes come from
`quality:record` ([pull outcomes](../../structure/run-log.md#pull-outcomes)), so the record loop
must run for a repository to have them.

`result`: `since` and `rows`, busiest first, each with the repository, origin, rule (null outside
Improve), the counts above, and the four rates.

## `operate:usage`

Scope `read`. What model calls used and cost, from the `agent/report` events of the run log
([agent calls](../../structure/run-log.md#agent-calls)).

```
tolva operate:usage [--repo <owner/name>] [--since <date>] [--subject pull/<n>]   # default: the last 30 days
```

Each report counts as the budgets count it: its `usage.calls`, or one call without a count. Tokens
are what the runner's CLI reported: input (cache reads and writes included), output, cache reads,
and cache writes. Cost counts metered calls only (an API key or a cloud provider, where the runner
reports a cost: Claude Code does, Codex does not); a call on a flat-rate subscription (a Claude
Code or Codex login to a plan) counts its calls and tokens but no money, whatever list price the CLI
quotes, and a report from before billing modes were recorded counts as metered. A
report's recipe is the one its run's `work/classified` event named (`none` without one); its model
is the report's `model`, else the model of its first agent report (`unknown` without one). The
cost per merged improvement is what `stage:improve`'s calls cost in the window divided by the
`pull/outcome` `merged` events of `improve` origin that happened in it (null without one).

The subscription windows are each agent's plan windows as its latest report gave them (in the
last eight days, whatever `--since` says): utilization, reset, whether the window still holds
(`current`, false once it has reset), the owner's ceiling for it (`agents.limits.subscription`), and
tolva's share: its calls and tokens in the window and how far utilization rose from its first
report in the window to its last (other use of the plan in between counts too).

`result`: `since`; `totals` (`calls`, `inputTokens`, `outputTokens`, `cacheReadTokens`,
`cacheWriteTokens`, `costUsd`); `billing`: the same totals for `metered` and `subscription` calls;
`groups` by `day` (oldest first), `repo`, `stage`, `recipe`, `subject` (`owner/name pull/154`), and
`model` (by cost, then calls), each row its `key` and the same totals; `improvements`: `merged`,
`costUsd`, `perMerged` (metered cost only); and `rateLimits`, one per agent and window: `agent`,
`plan`, `name` (`session`, `weekly`, ...), `usedPercent`, `resetsAt`, `observedAt`, `current`,
`ceiling` (null without one), and `tolva` (`calls`, `inputTokens`, `outputTokens`, `risePercent`).
The text output prints the totals (metered with their cost and subscription apart when both ran),
the cost per merged improvement while any call was metered, the subscription windows, and the top
ten rows of each group (the last ten days), with a cost column only while any call was metered.

## `operate:indicators`

Scope `read`. Each indicator's values on the default branch, per repository: what the web UI charts.

```
tolva operate:indicators [--repo <owner/name>] [--since <date>]   # default: everything recorded
```

Values come from the run log's repository-level `indicator/value` events (what `quality:record` and
`quality:check` recorded for default-branch commits; pull request heads are left out) and, when the
repository is checked out here (the daemon's clone of `--repo`, else the working directory when it is
that repository), from its [`tolva/history`](../../model/quality.md#history). One point is kept per
commit: the `tolva/history` value when it has one, with the newest status the run log recorded for it.
The high-water mark, drawdown, and trend are [evaluated](../../model/quality.md) over the series, with
the direction from the indicator's rule (`down` for a count, or when no registered rule names it). Each
repository's rules come from its own registry: the config and plugins of its default branch when it is
checked out here, else the built-in and owner plugins only, never the serving process's directory.

`result`: `since` (null without `--since`) and `series`, sorted by repository and indicator, each with
`repo`, `indicator`, `direction`, `points` (oldest first: `at`, `commit`, `value`, `status`, null for a
value nothing judged here), `latest`, `best`, `drawdown`, and `trend`.

## `operate:features`

Scope `read`. The [features](../../model/features.md) of a repository's default branch by status.

```
tolva operate:features [--repo <owner/name>]
```

It reads `.tolva/features` and the tests that name them at `origin/HEAD` (else `HEAD`) of the
daemon's clone of `--repo`, else of the working directory when it is that repository. Without a
checkout it returns empty groups with `ref` null.

`result`: `repo`, `ref`, and `statuses`: `proposed`, `goal`, `invariant`, and `retired`, each a list
sorted by id of features with `id`, `title`, `path`, `claims` (`text` and `result`: `pass`, `fail`,
`error`, or null), `passing` (claims passing, or null when none has a result), `evidence` (tests naming it), and
`issues`. A claim's `result` is its newest head-side `claim/result` on the repository subject in the
run log, which `quality:record --runtime` records for each default-branch commit it records
([run log](../../structure/run-log.md#kinds)); `error` means a failed setup kept its cases from
running. Pull request heads are left out: Verify's results judge a change, not the default branch,
and a merged head's tree is not the merge commit's once the branch moved. The web UI marks each claim
✓ pass, ✗ fail, ! error, or · not recorded.

## `operate:app`

Scope `forge`. Registers tolva's app on the forge, for forges that act as an app when one is
configured, and points the owner config at it. The [app guide](https://tolva-dev.github.io/tolva/getting-started/identity/) walks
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
config under `forges.<id>` (`forges.github.app.id` and `forges.github.app.privateKeyPath`), keeping the
rest of the file and its comments, and moving those keys out of a deprecated top-level `github:`
section. `--code` skips the page and exchanges a code obtained elsewhere. The key is never printed.

`--dry-run` prints the manifest and writes nothing. `result`: the forge, the app's id and slug, the
private key path, the owner config path, and the installation URL. `effects`: `register-app` and two
`write-file`.
