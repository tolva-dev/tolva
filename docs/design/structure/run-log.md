# Run log

The run log is the local record of what this tolva instance saw, asked, decided, and wrote. Today it
stores one row per command with its output envelope as an opaque blob
(`packages/cli/src/runtime/history/run-log.ts`); trust levels, [learning](../model/learning.md), the cost report, and
the web UI need to query it by what happened, so it becomes a log of typed events.

```
command run ──► events ──► run log (SQLite) ──► operate:log, web UI, trust, learning, cost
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
results do. Plugins may add kinds under their own prefix (`<plugin>:<kind>`).

## Kinds

| Kind                | Subject, version        | Payload                                                                                                             |
| ------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `command/run`       | from the command        | `command`, redacted `args`, `code`, `durationMs`, the envelope's `effects` and `errors`, its `result`               |
| `signal/snapshot`   | repository or pull, SHA | `digest`, counts by rule, and `{ rule, fingerprint, severity }[]` when the digest changed                           |
| `agent/task`        | pull, head SHA          | The [task](../interfaces/agent-contract.md#task) minus prompt and attachment text: `id`, `kind`, `mode`, files, ... |
| `agent/report`      | pull, head SHA          | The [report](../interfaces/agent-contract.md#report), or `failed` with the runner's reason; `run.usage` for cost    |
| `finding`           | pull, head SHA          | The [finding](../interfaces/verdicts.md#finding), its `effect`, and the index of the rule that gave it              |
| `verdict`           | pull, head SHA          | `status` (`tolva/verify`, `tolva/review`), `verdict`, finding fingerprints per effect                               |
| `decision/asked`    | the decision's subject  | `id`, `topic`, `question`, `options`, `default`, `where` ([decisions](../interfaces/decisions.md))                  |
| `decision/answered` | same                    | `id`, `author`, `verb`, `argument`, `reason`, comment URL, `valid` or why it was ignored                            |
| `decision/resolved` | same                    | `id`, `state`, chosen option, `by`: `rule`, `agent`, or `person`                                                    |
| `write`             | the written subject     | The [write](writes.md#recording): `kind`, `as`, `expected`, `outcome`, `ref`, rendered payload, source              |
| `indicator/value`   | repository or pull, SHA | `indicator`, `value`, `status`, `baseStatus`                                                                        |

Verdict overrides are `decision/*` events of topic `verdict`, so there is no separate override kind.
Every write a stage performs or drops, including model [intents](../interfaces/agent-contract.md#intents), is a
`write` event with its outcome; `reconcile` records its snapshot digest in the `command/run` of that pass.

## Readers

| Reader                                              | Reads                                                                         |
| --------------------------------------------------- | ----------------------------------------------------------------------------- |
| [Trust levels](../overview/concepts.md#trust-level) | `write` merges and later reverts, `decision/answered` per origin              |
| [Learning](../model/learning.md)                    | `decision/resolved` `by`, `agent/report` `declined` and `blocked`, overrides  |
| Cost report                                         | `agent/report` usage per kind, stage, and repository                          |
| Web UI and `operate:serve`                          | Latest `command/run` and `verdict` per pull request, open `decision/asked`    |
| `operate:log`                                       | Any kind; filters `--kind`, `--subject pull/154`, plus today's repo and since |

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
`command/run` `result` and full `signal/snapshot` sets are pruned after 90 days to their counts,
configurable as `runLog.retentionDays` in the owner config.

## Storage

SQLite at the same path as today (`$TOLVA_RUN_LOG`, else the XDG state directory). One `events`
table holds the envelope as columns (`subject` as text) and `payload` as JSON, indexed by
`(repo, subject, at)` and `(kind, at)`. `pragma user_version` tracks the schema. Migration from
today's `runs` table runs once on open: each row becomes a `command/run` event with a new run id,
subject `pull/<n>` or `repository`, version from the envelope's `commit`, and the envelope as its
payload; the old table is renamed `runs_v0` and dropped one release later.

## Ids and fingerprints

Two kinds of id, never mixed:

- **Local ids** (`id`, `run`, agent task `id`) are ULIDs. They exist only in the log and never
  appear on GitHub, because the log can be lost.
- **Fingerprints** name a thing that recurs across heads and runs: a signal, a finding, a decision,
  a ledger issue. They are `fingerprint(namespace, ...parts)` from `@tolva/plugin`: SHA-256 of the
  parts joined by NUL, first 16 hex characters.

| Thing                    | Namespace           | Parts                                                |
| ------------------------ | ------------------- | ---------------------------------------------------- |
| Signal                   | rule id             | The rule's `key`: target id, path, symbol, ...       |
| SARIF signal             | rule id             | tool, tool rule id, path, stable key or line         |
| `signals/new` finding    | reuses the signal's |                                                      |
| `ci/failed`              | finding kind        | check name                                           |
| `indicators/breach`      | finding kind        | indicator id                                         |
| `coverage/patch-below`   | finding kind        | path                                                 |
| `transition/*`           | finding kind        | path, or none                                        |
| `features/evidence-lost` | finding kind        | feature id, path                                     |
| `features/change*`       | `features/change`   | feature id; both kinds share it on purpose           |
| `review/finding`         | finding kind        | path, normalized title                               |
| `review/unavailable`     | finding kind        | reviewer                                             |
| Decision                 | `decision/<topic>`  | subject text (`pull/154`); one per topic and subject |
| Ledger issue             | none; written as is | `ledger/rule/<rule id>` or `ledger/plan/<id>`        |

A decision's subject text is `pull/154`, `issue/9`, `indicator/<id>`, or `repository`.

Stability rules:

1. **Same thing, same value on any head.** Parts never include SHAs, timestamps, severity, counts,
   or messages; a line number only when nothing steadier exists.
2. **Repository-relative POSIX paths**, ids as written in config; the repository is implicit.
3. **The parts of a namespace are its contract.** Changing them breaks `improve.ignore` entries and
   open markers, so it is a breaking change named in the changelog.
4. **Model text only for review findings**, lowercased with whitespace collapsed; such a
   fingerprint is weak, which is fine because overrides are bound to one head anyway.

Today's code follows this except `transition/*`, which uses the check name (`diff-budget`) as the
namespace, and `review/finding`, which hashes the raw title; the store pull request fixes both.

### Markers

Markers are `<!-- tolva:<name> [value | key=value …] -->` (new ones use `key=value`) and carry only fingerprints, SHAs, and rule ids,
never local ids or raw parts. `own` marks tolva's text; `fingerprint <fp>` ties an issue to a
decision id or ledger fingerprint; `improve rule=<rule> fingerprints=<fp,…>` lists the signals an
Improve pull request fixes; `revise <head>` binds an attempt to a head; `verify`, `review`, and
`land` are one per pull request, and their bodies list finding fingerprints for `/tolva accept`.
`decision version=<v> since=<time> asked=<time> [resolved=<verb>]` records, in a decision issue, the
version asked, when it was asked on it, when the issue was opened, and the option tolva applied
([`repo:decisions`](../interfaces/cli/repo.md#repodecisions)); it adds versions, times, and verbs to
what a marker may carry, still never local ids or raw parts.

## Open questions

- Should `review/finding` fingerprints drop the title and use path and line range instead?
- Several machines each keep a log; ULIDs allow merging them later, but nothing does yet.
