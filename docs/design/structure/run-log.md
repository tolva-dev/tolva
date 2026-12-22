# Run log

The run log is the local record of what this tolva instance saw, asked, decided, and wrote: a log of
typed events, so trust levels, [learning](../model/learning.md), the usage report, and the web UI can
query it by what happened. The envelope and the payload schemas are pure code in
`packages/core/src/events/`; the store is `packages/runtime/src/history/run-log.ts`.

```
command run ──► events ──► run log (SQLite) ──► operate:log, web UI, trust, learning, usage
 one run id      typed,      append-only,
                 one subject  local only
```

## Event

Every event has the same envelope; only `payload` depends on `kind`.

| Field     | Example                       | Notes                                                                |
| --------- | ----------------------------- | -------------------------------------------------------------------- |
| `id`      | `01JE3…`                      | ULID, unique per event; sorts by time                                |
| `run`     | `01JE2…`                      | ULID of the command run that emitted it                              |
| `at`      | `2026-11-30T09:12:44Z`        | When it happened, UTC                                                |
| `repo`    | `tolva-dev/tolva`             | `owner/name`                                                         |
| `subject` | `{ kind: pull, number: 154 }` | `pull`, `issue`, `spec`, or `repository`; written `pull/154` as text |
| `version` | `c3f8bb0…`                    | What it is bound to: head SHA, spec revision, commit, or `null`      |
| `kind`    | `verdict`                     | Selects the payload schema (below)                                   |
| `v`       | `1`                           | Version of that payload schema                                       |
| `payload` | `{ … }`                       | Typed per kind, validated with zod before it is written              |

The log as a whole carries a schema version (`tolva.run-log/v1`); a payload change that old readers
cannot ignore bumps `v` for that kind only, as [agent contract](../interfaces/agent-contract.md#versioning)
results do. Plugins may add kinds under their own prefix (`<plugin>:<kind>`) by registering the
payload schema ([`events`](../interfaces/providers.md#eventkindspec)); an unknown kind is rejected.

## Kinds

| Kind                  | Subject, version                         | Payload                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `command/run`         | from the command                         | `command`, redacted `args`, `code`, `durationMs`, the output `envelope` (`result`, `effects`, `errors`) or raw text                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `signal/snapshot`     | repository or pull, SHA                  | `digest`, counts by rule, and `{ rule, fingerprint, severity }[]` when the digest changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `agent/task`          | pull, issue, or repository, SHA          | `stage`, the [task](../interfaces/agent-contract.md#task) minus prompt and attachment text, digests per prompt layer, `outcome`, `checks`                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `agent/report`        | pull, issue, or repository, SHA          | `stage`, `agent`, `model`, `outcome` (`ran`, `error`, `skipped`, `failed`), `reason`, `usage` (`calls`, `inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheWriteTokens`, `costUsd`), `billing` (`mode`: `subscription` or `metered`, `plan`, rate-limit `windows`), `tasks`, the full `reports`                                                                                                                                                                                                                                                                                                                    |
| `finding`             | pull, head SHA                           | `status` and the judged [finding](../interfaces/verdicts.md#finding) with its `effect` and `because`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `verdict`             | pull, head SHA                           | `status` (`tolva/verify`, `tolva/review`), `origin` (verify), `verdict`, finding fingerprints per effect                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `decision/asked`      | the decision's subject                   | `id`, `topic`, `about`, `question`, `options`, `default`, `where` ([decisions](../interfaces/decisions.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `decision/answered`   | same                                     | `id`, `author`, `verb`, `argument`, `reason`, comment URL, `valid` or why it was ignored                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `decision/resolved`   | same                                     | `id`, `state`, chosen option, `by`: `rule`, `agent`, or `person`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `write`               | the written subject                      | The [write](writes.md#recording): `kind`, `as`, `expected`, `outcome`, `ref`, created `number`, rendered payload, source                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `indicator/value`     | repository or pull, SHA                  | `indicator`, `value`, `status`, `base`, `baseStatus`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `work/limited`        | the item's subject                       | `kind` of the work item and the `reason`: the hold, budget, rate limit, or `quota` (the forge's API rate limit) that held it back, and for `quota` `until`, when it resets                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `work/stuck`          | the item's subject                       | `kind` of the work item, `startedAt`, and the `deadlineAt` it ran past                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `work/classified`     | issue, text; pull, head                  | `workType`, `source` (`override`, `rule`, `plan`, `judgment`, `default`), `reason`, the `recipe` that does it, and for a judgment the `digest` of the text it read ([recipes](../work/classification.md))                                                                                                                                                                                                                                                                                                                                                                                                               |
| `rank/result`         | repository, base commit                  | `use`, the input `digest`, the `order` of candidate ids, and `reasons`: a [`rank`](scheduler.md#bounded-judgment) result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `improve/declined`    | repository, base commit                  | `rule`, `fingerprints`, `outcome` (`declined`, `blocked`, `rejected`), the agent's or Verify's `reason`, the `suppress` intents it recorded, and for `rejected` the `pull` Land closed: an Improve candidate that came to nothing ([declined candidates](../stages/improve/README.md#declined-candidates), [no effect](../stages/improve/README.md#pull-requests-with-no-effect))                                                                                                                                                                                                                                       |
| `pull/outcome`        | pull, merge commit                       | `outcome` (`merged`, `closed`, `reverted`), `origin`, Improve `rule`, forge time `at`, `commit`, reverting `by`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `notification`        | the item's subject                       | `key`, `reason`, `channel`, `notifier`, `outcome` (`sent`, `failed`), `digest`, masked `error` ([notifications](../interfaces/decisions.md#notifications))                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `claim/result`        | repository or pull, SHA                  | `feature`, `claim`, `side` (`head`, `base`), `result` (`pass`, `fail`, `error`), `reason`, `recordings`: one per claim and side                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `smoke/result`        | repository or pull, SHA                  | `name`, `side`, `result`, `reason`, `recordings`: one per smoke check and side                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `differential/result` | pull, SHA                                | `name`, `input`, `result` (`same`, `changed`, `error`), `reason`, `recordings`: one per differential check and input, comparing base and head                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `attempt/result`      | the agent calls' scope                   | `stage`, `step`, `strategy` (`retry`, `best-of`, `panel`, `climb`), `attempts` (`index`, `agent`, `status`, `detail`, `newSignals` (left out when not measured), `diffLines`), `chosen`, `skipped`, panel `findings`                                                                                                                                                                                                                                                                                                                                                                                                    |
| `recipe/result`       | pull, the opened commit or a later head  | `stage`, `recipe`, `workType`, `test`, `calls` (where its agent calls are), `steps` (`step`, `status`, `detail`, `agent`, `attempt`, `evidence`), `attempts`, a perf recipe's `bench` (`name`, `unit`, `better`, `base` and `head` with `value`, `samples`, `stddev`, `worse`, `outcome`)                                                                                                                                                                                                                                                                                                                               |
| `tradeoff/result`     | pull, head SHA                           | `status`, `net`, `class` (`improved`, `neutral`, `worse`), `band`, `deltas` (`id`, `aspect`, `unit`, `base`, `head`, `delta`, `scale`, `weight`, `score`, `informational`, `kind`, `relative` (`expected`, `excess`, `absolute`), `parts` changed most), `sizing` (`relative`, `reason`, `growth`, `absoluteNet`), `change` values, `offsets` (`rule`, `finding`, `effect`, `applied`, `reason`), `requirements` (`requirement`, `workType`, `check`, `indicator`, `met`, `reason`), `lowered` findings, `decision` fingerprints, `intent` (`justified`, `reason`, `agent`) ([trade-off](../stages/verify/tradeoff.md)) |
| `release/candidate`   | pull, the opened commit                  | `version`, `since` (the last tag), `bump`, `reasons`, the `pulls` the notes list, the `manifests` bumped, whether `prose` came from a `draft-release-notes` call ([release](../stages/release.md#candidate))                                                                                                                                                                                                                                                                                                                                                                                                            |
| `release/verified`    | pull, head SHA                           | `version`, `since`, and each package smoke (`id`, `status`, `reason`) of a release candidate                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `release/published`   | pull, the merge commit                   | `version`, `tag`, `commit`, and the forge release `url`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `storage/pruned`      | repository `*` (the machine), no version | `by` (`daemon`, `command`) and per store (`tools`, `releases`, `recordings`, `clones`, `temp`) how many entries it `removed` and their `bytes` ([storage](scheduler.md#storage))                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `daemon/exit`         | repository `*` (the machine), no version | `reason` (`signal`, `once`, `update`, `error`, `crashed`), `pid`, `startedAt`, `passes`, the drain `signal`, the error `message`, and a self-update's `update` (`from`, `to`, `outcome`) ([status and drain](scheduler.md#status-and-drain))                                                                                                                                                                                                                                                                                                                                                                            |

Verdict overrides are `decision/*` events of topic `verdict`, so there is no separate override kind.
`decision/resolved` is recorded once a decision is answered (`by: person`), defaulted (`by: rule`),
or superseded; an open decision records nothing.
Every write a stage performs or drops, including model [intents](../interfaces/agent-contract.md#intents), is a
`write` event with its outcome; `reconcile` records its snapshot digest in the `command/run` of that pass.

### Emitters

Commands record events through `ctx.events`, which stamps the id, the run, the time, and `v`. A
plain CLI run has no sink and records nothing; the daemon passes the run log to every command it
invokes, then appends that command's `command/run` under the same run id. `ctx.events.query` reads
earlier events for the [rate limits](writes.md#rate-limits), [budgets](llm.md#budgets), recorded
`rank` results, and Improve's [declined candidates](../stages/improve/README.md#declined-candidates): the run
log when the daemon passed one (`history`), else only what the command itself recorded.

| Kind                                     | Emitted by                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `command/run`                            | `operate:daemon`, for every command it runs                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `signal/snapshot`, `indicator/value`     | `quality:check` (repository at HEAD), `quality:record` (the recorded commit), `stage:verify` (the pull request head, with the base's value and status)                                                                                                                                                                                                                                                                                                                                 |
| `decision/asked`                         | `repo:decisions` for each decision issue it opens (`where: issue/<n>`); `stage:verify` when the verdict needs a decision, once per head (`where: pull/<n>`), of topic `tradeoff` when the trade-off asks it, else `verdict`                                                                                                                                                                                                                                                            |
| `finding`, `verdict`                     | `stage:verify` (`tolva/verify`) and `stage:review` (`tolva/review`); `stage:verify` adds a `tradeoff/result` after its `verdict`                                                                                                                                                                                                                                                                                                                                                       |
| `decision/answered`, `decision/resolved` | `stage:verify` and `stage:review` for the `verdict` topic on their head (`stage:verify` also records the resolution for an asked `tradeoff` decision); `stage:decide` after posting an answer                                                                                                                                                                                                                                                                                          |
| `agent/task`, `agent/report`             | Every agent call, under the `stage` [below](#agent-calls): one `agent/task` per call, then the `agent/report` that links it. A judgment call has one report, `stage:review` one per reviewer outcome, an edit call one per reply and one per runner failure; a `judge-case` verdict reused from an earlier call records neither                                                                                                                                                        |
| `write`                                  | The [writer](writes.md#recording), one per write any command makes or drops                                                                                                                                                                                                                                                                                                                                                                                                            |
| `work/limited`                           | `operate:daemon`, when admission holds an item back for a new reason                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `work/stuck`                             | `operate:daemon`, once per item still running past its kind's deadline                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `work/classified`                        | `stage:build --implement`, once per planned issue it implements, before the recipe runs (with the `agent/task` and `agent/report` of a `classify-work` call, stage `build-classify`); `stage:verify` and `stage:review`, once per pull request head and type they classified (a `classify-work` call is stage `pull-classify`)                                                                                                                                                         |
| `rank/result`                            | `stage:improve` and `repo:triage`, when `scheduler.rank.improve` or `scheduler.rank.triage` is on and a valid `rank` result came back for a new input (with its `agent/task` and `agent/report`, stage `rank`)                                                                                                                                                                                                                                                                         |
| `improve/declined`                       | `stage:improve`, when the fix agent replies `declined` or `blocked`; `stage:land`, when it closes an Improve pull request `tolva/verify` rejected (`rejected`); Improve's cool-down and `stage:learn` read it back                                                                                                                                                                                                                                                                     |
| `pull/outcome`                           | `quality:record`, once per pull request and outcome, for the recently closed pull requests and the reverts it finds ([below](#pull-outcomes))                                                                                                                                                                                                                                                                                                                                          |
| `notification`                           | `operate:daemon`, after each pass, once per item it sent or failed to send to each owner channel                                                                                                                                                                                                                                                                                                                                                                                       |
| `claim/result`, `smoke/result`           | `stage:verify` (the pull request head, and the base where a case reran there), when runtime methods ran; `quality:record --runtime` (the recorded default-branch commit, head side only)                                                                                                                                                                                                                                                                                               |
| `differential/result`                    | `stage:verify` (the pull request head), when differential checks were selected and allowed to run                                                                                                                                                                                                                                                                                                                                                                                      |
| `attempt/result`                         | A recipe step run with `retry`, `bestOf`, or `climb`, under its binding's scope; `stage:review` once per panel step (`review`, `refute`) when the code was reviewed by a panel                                                                                                                                                                                                                                                                                                         |
| `recipe/result`                          | `stage:build --implement` and `stage:improve`, once per pull request they open from a recipe, on the pull request at the commit they opened; once per run that opened none (a failed gate, a blocked or declined agent, a replan, a held proposal), on the planned issue (Build) or the repository (Improve) at the commit the recipe started from; `stage:verify`, once per later head of such a pull request it re-runs the gates on, at that head ([evidence](../work/evidence.md)) |
| `release/candidate`, `release/published` | `stage:release`: once per candidate it opens, on the pull request at the commit it opened; once per merged candidate it tags, on that pull request at the merge commit                                                                                                                                                                                                                                                                                                                 |
| `release/verified`                       | `stage:verify`, beside the verdict of a release candidate's head                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `storage/pruned`                         | `operate:daemon`, when its storage step removed something; `operate:prune`, when it removed something (not under `--dry-run`)                                                                                                                                                                                                                                                                                                                                                          |
| `daemon/exit`                            | `operate:daemon`, once as it exits (drained, `--once`, a self-update, an error nothing caught), and at start for the daemon before it that died without one (`crashed`)                                                                                                                                                                                                                                                                                                                |

A `signal/snapshot` digests the sorted `rule:fingerprint` pairs; it carries the full set only when
the digest differs from the last snapshot of the same repository and subject the command can read,
and counts by rule always. A `decision/asked` on an indicator (`breach`) is recorded on the
repository, with the decision's own subject in `about` (`indicator/<id>`). Plugin kinds are
recorded through `ctx.events` like any other; their `v` defaults to 1. An `agent/report` from
[agent contract](../interfaces/agent-contract.md#report) runs carries those reports in full in
`reports`, each validated against its kind's report schema.
A `claim/result` folds the cases of one claim: `fail` when any failed (with the first failure's
`reason`), `error` with the setup's reason when a failed setup kept the side from running, or with
why when a case to [judge](../stages/verify/runtime.md#judged-cases) could not be judged, such as
one beyond the run's cap of `judge-case` calls; a verdict reused from an earlier call with the same
input digests records no new `agent/task` or `agent/report`. Runtime
methods the owner did not allow on this machine record nothing.
An `agent/task` holds the task's `id`, `kind`, `mode`, repository, head, base, goal, files,
constraints, budget, rounds, and session, with the instructions and each attachment as `{ digest,
size }`, and `layers`: each non-empty [prompt layer](../work/tasks.md#prompt-layers) (`contract`, `kind`,
`work-type`, `repository`, `owner`) as `{ name, digest, size }`, so outcomes can be compared per
prompt version, and `attempt`, the index of the
[attempt](../work/attempts.md) it belongs to when a strategy ran several (none for a single
attempt; its `agent/report` carries the same); its `outcome` is the report's status or `failed` with the `reason`, and an edit reply adds
the `checks` that followed. Its `agent/report` lists the task ids in `tasks`, and the reports echo
them in `task.id`. An edit call (`fix-signals`, `repair-tests`, `resolve-conflicts`) records one
`agent/report` per reply with that reply's report, the intents
[screened](../interfaces/agent-contract.md#intents) out as `dropped` with why (schema, kind, policy,
or limit), and `checks` (`passed`, `failed`, `refused`, or `not-run` for `blocked` and
`declined`); a review's `agent/report` carries its dropped intents the same way. `stage:improve` records
it on the repository at the base commit, before a pull request exists; `stage:revise` on the pull
request head.

### Agent calls

Every agent call is recorded, and budgeted, under a `stage`: the per-kind daily budget and the
scheduler's admission count usage by it. Its `agent/report` carries the `usage` the runner's CLI
reported, summed over the call's rounds: input tokens (cache reads and writes included), output
tokens, `cacheReadTokens` and `cacheWriteTokens` as parts of the input, and `costUsd` where the
runner reports a cost (Claude Code's `result` event gives `total_cost_usd`; Codex's
`exec --json` gives tokens only), and the `model` that answered when the runner names it (Claude
Code's main model by output, Codex the model the recipe asked for). It also carries the call's
`billing` (also on each report's `run`): `subscription` for a flat-rate plan, with the plan and its
rate-limit windows after the call, or `metered`; a report without one counts as metered.
[`operate:usage`](../interfaces/cli/operate.md#operateusage) sums them per day, repository, stage,
recipe (from the run's `work/classified`), subject, and model, pricing only metered calls, and
reads each agent's latest windows from the reports.

| Command                              | `stage`           | Task kinds                                           | Subject, version                |
| ------------------------------------ | ----------------- | ---------------------------------------------------- | ------------------------------- |
| `stage:build`                        | `build`           | `build-round`, `plan-spec`                           | The idea's issue, base commit   |
| `stage:build --implement`            | `build-classify`  | `classify-work`                                      | The planned issue               |
| `stage:build --implement`            | `build-implement` | `implement-plan`, `reproduce-bug`                    | The planned issue               |
| `feature:cases`                      | `cases`           | `draft-claim-cases`                                  | Repository, head                |
| `repo:triage`                        | `triage`          | `triage-idea`                                        | The idea's issue, base commit   |
| `repo:triage`, `stage:improve`       | `rank`            | `rank`                                               | Repository, base commit         |
| `repo:init --draft`, `--investigate` | `init`            | `draft-model`, `investigate-setup`                   | Repository, base commit         |
| `stage:improve`                      | `improve`         | `fix-signals`                                        | Repository, base commit         |
| `stage:revise`                       | `revise`          | `repair-tests`, `resolve-conflicts`                  | Pull request, head              |
| `stage:review`                       | `review`          | `review` or `dependency-review`; `refute` in a panel | Pull request, head              |
| `stage:verify`                       | `verify`          | `judge-case`, `judge-tradeoff`                       | Pull request, head              |
| `stage:verify`, `stage:review`       | `pull-classify`   | `classify-work`                                      | Pull request, head              |
| `stage:release`                      | `release`         | `draft-release-notes`                                | Repository, default branch head |

### Pull outcomes

`quality:record` reads the forge's recently closed pull requests and records each one's end once:
`merged` with its merge commit, or `closed`. Each carries the pull request's origin (as Verify
classifies it) and, for Improve, the rule from its `improve` marker, and `at` is when it happened on
the forge, so a first pass over old pull requests does not crowd the current day's window. A merged pull
request is `reverted` when a later commit on the default branch says `This reverts commit <sha>`
for its merge commit (the standard revert message, kept by most merge strategies), or when a merged
pull request is the forge's revert of it (for `github`, the Revert button's `revert-<n>-…` branch or
`Reverts owner/repo#<n>` body, recognized in the plugin as `reverts`); `by` names the commit or the
pull request. Applied Improve `pull-open` writes carry the `number` they opened, and Verify's
`verdict` its `origin`, so rates can group overrides and openings without asking the forge again.

## Readers

| Reader                                              | Reads                                                                                                                                  |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| [Trust levels](../overview/concepts.md#trust-level) | `operate:rates`: `pull/outcome`, Improve `pull-open`, `verdict`, `decision/*`                                                          |
| [Learning](../model/learning.md)                    | `decision/resolved` `by`, `agent/report` `declined` and `blocked`, overrides                                                           |
| `operate:usage` (the web UI's usage page)           | `agent/report` usage by day, repository, stage, recipe, subject, and model                                                             |
| Budgets and rate limits                             | Today's and this month's `agent/report` usage; the latest subscription windows; `write` outcomes                                       |
| Web UI and `operate:serve`                          | Latest `command/run`, `verdict`, and `pull/outcome` per pull request or issue, open `decision/asked`, job analytics from `command/run` |
| `operate:indicators` (the web UI's charts)          | Repository-level `indicator/value`, with `tolva/history` when checked out                                                              |
| `operate:features` (the web UI's features table)    | Newest repository-level head `claim/result` per feature claim                                                                          |
| Notifications                                       | `decision/*`, `write` (escalations, learn), `work/limited`, `notification`                                                             |
| `operate:log`                                       | Any kind; filters `--kind`, `--subject pull/154`, plus today's repo and since                                                          |

## What stays in `tolva/history`

The orphan branch [`tolva/history`](../model/quality.md#history) keeps indicator values per default
branch commit, because drawdown and trend must give the same answer locally and in CI. The rule:

- **In the repository** (`tolva/history`, `.tolva/`, markers on GitHub): anything a decision depends
  on that CI or a second machine must reproduce.
- **In the local log**: what this instance did and why. Losing it loses audit and trust evidence,
  never correctness; [reconcile](reconcile.md) rebuilds state from GitHub.

`indicator/value` events also cover pull request heads and are what the web UI charts; they are
never an input to drawdown. A trust level change is a policy pull request that quotes its numbers,
so the evidence that justified it outlives the log.

## Retention and privacy

| Stored                                                         | Not stored                                                  |
| -------------------------------------------------------------- | ----------------------------------------------------------- |
| Report `summary`, `result`, `blockers`, intent bodies          | Prompts and attachment text (kept as digest and size)       |
| Review finding titles and reasoning                            | Transcripts, tool calls, thinking                           |
| Finding messages, decision questions, comment reasons          | Tokens, environment, headers, `--input` contents            |
| Command args, values of secret-like options (`*token*`) masked | Raw args before redaction                                   |
| File paths and line numbers                                    | File contents, except what a report or finding already says |

The stored model text is exactly the text that may leave the machine through
[rendering](../interfaces/agent-contract.md#text-that-leaves-the-machine), so the log holds nothing more sensitive
than GitHub could. The file is created `0600` and never pushed. Typed events are kept; the
`command/run` envelope and full `signal/snapshot` sets are pruned after 90 days to their counts
(`{ pruned: true, commit, effects, errors }` and `digest` with `counts`), configurable as
`runLog.retentionDays` in the owner config. `operate:daemon` prunes when it starts and then once a
day, and logs a `pruned` line when something shrank. Recorded arguments mask the values of options
whose name contains `token`, `secret`, `key`, or `password` (`--token ***`, `--api-key=***`).

### Recordings

The run log keeps no command output. What a runtime method's command printed, and the files its case
declared, are kept as [recordings](../stages/verify/runtime.md#recordings) in a directory next to
the log (`$TOLVA_RECORDINGS`, else `recordings/` in the XDG state directory): each stream's last
64 KiB with the values of secret-like environment variables masked, and declared files of up to
5 MiB from inside the worktree, `0700`/`0600` and never pushed. Result events name them in
`recordings`; a verification's recordings are removed once untouched for `storage.recordings.maxAgeDays`
(default `runLog.retentionDays`), oldest first past `storage.recordings.maxSizeMb`, by the daemon's
hourly storage prune and `operate:prune` ([storage](scheduler.md#storage)).

## Storage

SQLite at `$TOLVA_RUN_LOG`, else in the XDG state directory. One `events`
table holds the envelope as columns (`subject` as text) and `payload` as JSON, indexed by
`(repo, subject, at)` and `(kind, at)`. `pragma user_version` tracks the schema. A legacy `runs`
table is migrated once on open: each row becomes a `command/run` event with a new run id,
subject `pull/<n>` or `repository`, version from the envelope's `commit`, and the envelope as its
payload's `envelope` (with empty `args`); the old table is renamed `runs_v0` and dropped by the first
pruning pass after its newest row has left the retention window, since it holds the full envelopes
retention removes. `append` validates every event against its kind's schema before writing it.

Several processes write the log at once: the daemon, the commands it runs, and a person's commands.
The database uses the write-ahead log (`journal_mode = wal`), so readers read while one process
writes, and a writer waits up to ten seconds (`busyTimeoutMs`) for another's write instead of failing
with `database is locked`; a daemon append that failed was logged and its event lost, which
under-counted budgets. Migrations take the write lock first (`begin immediate`) and read
`user_version` under it, so two processes opening a new log at once never run a step twice.

## Ids and fingerprints

Two kinds of id, never mixed:

- **Local ids** (`id`, `run`, agent task `id`) are ULIDs. They exist only in the log and never
  appear on GitHub, because the log can be lost.
- **Fingerprints** name a thing that recurs across heads and runs: a signal, a finding, a decision,
  a ledger issue. They are `fingerprint(namespace, ...parts)` from `@tolva/plugin`: SHA-256 of the
  parts joined by NUL, first 16 hex characters.

| Thing                    | Namespace                 | Parts                                                |
| ------------------------ | ------------------------- | ---------------------------------------------------- |
| Signal                   | rule id                   | The rule's `key`: target id, path, symbol, ...       |
| SARIF signal             | rule id                   | tool, tool rule id, path, stable key or line         |
| `signals/new` finding    | reuses the signal's       |                                                      |
| `ci/failed`              | finding kind              | check name                                           |
| `indicators/breach`      | finding kind              | indicator id                                         |
| `coverage/patch-below`   | finding kind              | path                                                 |
| `transition/*`           | finding kind              | path, or none                                        |
| `features/evidence-lost` | finding kind              | feature id, path                                     |
| `features/change*`       | `features/change`         | feature id; both kinds share it on purpose           |
| `review/finding`         | finding kind              | path, normalized title                               |
| `review/disputed`        | reuses `review/finding`'s |                                                      |
| `review/unavailable`     | finding kind              | reviewer                                             |
| Decision                 | `decision/<topic>`        | subject text (`pull/154`); one per topic and subject |
| Ledger issue             | none; written as is       | `ledger/rule/<rule id>` or `ledger/plan/<id>`        |

A decision's subject text is `pull/154`, `issue/9`, `indicator/<id>`, or `repository`.

Stability rules:

1. **Same thing, same value on any head.** Parts never include SHAs, timestamps, severity, counts,
   or messages; a line number only when nothing steadier exists.
2. **Repository-relative POSIX paths**, ids as written in config; the repository is implicit.
3. **The parts of a namespace are its contract.** Changing them breaks `improve.ignore` entries and
   open markers, so it is a breaking change named in the changelog.
4. **Model text only for review findings**, lowercased with whitespace collapsed; such a
   fingerprint is weak, which is fine because overrides are bound to one head anyway.

### Markers

Markers are `<!-- tolva:<name> [value | key=value …] -->` (new ones use `key=value`) and carry only fingerprints, SHAs, and rule ids,
never local ids or raw parts. `own` marks tolva's text; `fingerprint <fp>` ties an issue to a
decision id or ledger fingerprint; `improve rule=<rule> fingerprints=<fp,…>` lists the signals an
Improve pull request fixes; `revise <head>` binds an attempt to a head; `verify`, `review`, and
`land` are one per pull request, and their bodies list finding fingerprints for `/tolva accept`.
`decision version=<v> since=<time> asked=<time> [topic=<id>] [resolved=<verb>]` records, in a
decision issue, the version asked, when it was asked on it, when the issue was opened, its topic
(so its default deadline can be read from the issue alone), and the option tolva applied
([`repo:decisions`](../interfaces/cli/repo.md#repodecisions)); it adds versions, times, and verbs to
what a marker may carry, still never local ids or raw parts.
