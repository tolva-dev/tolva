# Writes

Every change that leaves the machine (a comment, a label, a status, a review, an issue, a push, a
merge) is a **write**, and every write goes through one writer. Stages, the [reconcile](reconcile.md)
apply step, and [intents](../interfaces/agent-contract.md#intents) build writes as data; only the writer turns them
into forge calls. Identity, markers, the hold, compare-and-set, rate limits, `--dry-run`, and the run
log record are decided there once, not in each command.

```
stage / reconcile apply / intent ──► Write[] ──► render ──► hold ──► limit ──► compare ──► perform ──► record
                                      (data)     text,      stop     per       re-read     as the     one run log
                                                 markers    switch   kind      expected    identity   row per write
```

## Write

| Field      | Example                                  | Notes                                                                 |
| ---------- | ---------------------------------------- | --------------------------------------------------------------------- |
| `kind`     | `summary-comment`                        | One of the kinds below; fixes the payload, the checks, and the limits |
| `subject`  | `{ kind: pull, number: 154 }`            | A pull request, an issue, a branch, or the repository                 |
| `payload`  | `{ marker: verify, body }`               | Plain content; text is rendered by the writer, never pre-rendered     |
| `expected` | `{ head: 9a1b2c3… }`                     | The facts the write depends on (below)                                |
| `as`       | `tolva`                                  | `tolva` or `person`; see identity                                     |
| `source`   | `{ command: stage:land, action: merge }` | The command, reconcile action, or intent id that asked for it         |

| Kind              | Payload                                | Expected state                                      | Same write twice     | While held |
| ----------------- | -------------------------------------- | --------------------------------------------------- | -------------------- | ---------- |
| `comment`         | body                                   | Head, when the comment is about one                 | A second comment     | Allowed    |
| `summary-comment` | marker name, body                      | Comment revision                                    | Updates in place     | Allowed    |
| `answer`          | body (`/tolva <verb> …`)               | Decision version                                    | A second comment     | Allowed    |
| `label`           | add, remove                            | Current labels                                      | No-op                | Allowed    |
| `status`          | sha, context, state, description       | sha is still the head                               | Overwrites           | Allowed    |
| `check-run`       | sha, name, conclusion, summary         | sha is still the head                               | Updates by sha, name | Allowed    |
| `review`          | commit, body, inline comments          | Head equals commit; no tolva review on it           | Skipped              | Allowed    |
| `issue-create`    | role, fingerprint, title, body, labels | No open issue with the fingerprint and role label   | Becomes an update    | Allowed    |
| `issue-update`    | number, title, body, labels to add     | Body revision                                       | No-op when equal     | Allowed    |
| `issue-close`     | number, reason                         | Open; fingerprint no longer reported                | No-op                | Allowed    |
| `pull-open`       | branch, base, title, body              | No open pull request from the branch                | Becomes `pull-body`  | Stopped    |
| `pull-body`       | number, body                           | Head                                                | No-op when equal     | Stopped    |
| `push`            | branch, commit                         | Remote branch at the expected SHA, or absent if new | No-op when equal     | Stopped    |
| `update-branch`   | number                                 | Head and base                                       | No-op                | Stopped    |
| `merge`           | number, sha, title                     | Head equals the verified SHA; required checks green | Fails: closed        | Stopped    |

Commits stay local work in a temporary worktree; the write is the push. `check-run` is the planned
successor of `status` where the GitHub App is installed.

## Expected state

A write carries the same `Expected` facts as a reconcile action (head, base, labels), plus `ref` (a
remote branch SHA) and `revision` (a digest of the comment or issue body tolva last wrote). Just
before performing, the writer re-reads only those facts, once per subject per batch, and drops the
write as `stale` when one differs; the subject is queued for another pass.

Where the forge can check atomically, the expected value is passed through, so a change between the
re-read and the write fails the write instead of racing it: `merge` sends the head SHA,
`update-branch` sends `expected_head_sha`, and `push` uses `--force-with-lease=<branch>:<sha>` (or a
plain fast-forward push). A write with no expected facts is allowed only for `comment`, `answer`, and
`issue-create`, which the fingerprint search guards.

A batch (an escalation is `label` then `summary-comment`) runs in order and stops at the first write
that is not applied, so a later write never acts on a world the earlier one found moved.

## Identity

| `as`     | Credential                                                    | Used for                   |
| -------- | ------------------------------------------------------------- | -------------------------- |
| `tolva`  | The GitHub App installation token, else the user token (#155) | Every kind except `answer` |
| `person` | The owner's own token (`gh auth`, `GH_TOKEN`); never the App  | `answer` only              |

Pushes use the same credential as API writes, so the App is the pusher and the author (#158).
`check-run` needs the App; with a user token the writer falls back to `status`. An `answer` is a
person's [decision](../interfaces/decisions.md#channels) posted by `tolva decide` or the web UI: it carries no tolva marker, and the writer
refuses it when the only credential is the App, because App comments never count as answers. No
intent can produce a `person` write.

## Outbound text

The writer renders every text field: comment and review bodies, inline comments, issue and pull
request titles and bodies, status descriptions, check-run summaries, and merge titles. Rendering is
[text that leaves the machine](../interfaces/agent-contract.md#text-that-leaves-the-machine): `outboundText`
removes HTML comments, turns mentions into code spans, and truncates to the field limit (status
description 140, titles 200, bodies 60,000). Then it appends the markers the kind needs from
`markers.ts`: the summary marker, the issue fingerprint, the head a revise comment is bound to, and
`ownMarker` on all of them except `answer`. Callers name a marker; they never write `<!-- tolva:`
themselves, so no path can forge or forget one.

## Hold

An open `tolva:hold` issue stops the kinds marked "Stopped": every write that changes code, branches,
or history. Reports, labels, and the ledger continue, as in [reconcile](reconcile.md#hold). `decide`
still turns held actions into `none`; the writer's check is the backstop for commands that are not
reconcile loops yet, and it is read once per batch. A held write is recorded as `held`.

## Rate limits

Limits are counted per repository and kind from the run log, so a restart does not reset them. They
live next to the model budgets in the owner config and share their counters and reporting (#111);
repository policy may lower a limit, never raise it.

| Kind           | Default                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------- |
| `issue-create` | One per run; decision role: one per repository per day, none while one is open for the subject |
| `comment`      | One per subject, head, and source                                                              |
| `push`         | The revise round limit per pull request head chain                                             |
| `pull-open`    | One per rule or plan; open tolva pull requests capped per repository                           |
| `merge`        | Serialized per repository                                                                      |

A limited write is recorded as `limited` and deferred to a later pass; it is not an error.

## Dry run

With `--dry-run` the writer runs render, hold, limit, and compare against the real forge, and skips
only perform. Each write ends as `dry-run` with its rendered payload, and `effects` shows it with
`applied: false`. Commands stop branching on `dryRun` themselves.

## Recording

Each write produces one `write` event in the [run log](run-log.md): subject, kind, `as` and the
resolved identity, expected and observed facts, the outcome, the forge reference (URL or SHA), the
rendered payload, and its source. The command envelope's `effects` are built from these events, so
the output and the log cannot disagree. Tokens never reach an event.

| Outcome     | Means                                                                  |
| ----------- | ---------------------------------------------------------------------- |
| `applied`   | Performed                                                              |
| `unchanged` | Nothing to do: the forge already holds it                              |
| `stale`     | An expected fact differed; the subject is queued for another pass      |
| `held`      | Stopped by the hold                                                    |
| `limited`   | Over a rate limit; deferred                                            |
| `refused`   | Not allowed: an intent kind the task may not produce, or a trust level |
| `dry-run`   | Everything but perform ran                                             |
| `failed`    | The forge or git returned an error                                     |

The rendered payload is stored as written: it is text that was meant for GitHub, so it holds nothing
the forge does not.

## Sources

| Source             | Becomes                                                                                |
| ------------------ | -------------------------------------------------------------------------------------- |
| Reconcile `merge`  | `merge`, with the action's expected head                                               |
| `update-base`      | `update-branch`                                                                        |
| `escalate`         | `label` (`tolva:needs-human`) then `summary-comment`                                   |
| `revise`           | `push` (lease on the head) then `comment`, or `comment` / `pull-body` for text repairs |
| `ledger`           | `issue-create`, `issue-update`, `issue-close` by fingerprint                           |
| `verify`, `review` | `status` and `summary-comment`; `status` and `review`                                  |
| Intent `comment`   | `comment` on the task's pull request, expected head = the task's head                  |
| Intent `decision`  | `issue-create` with the decision role, when no pull request fits                       |
| Intent `suppress`  | `push` and `pull-open` from `stage:learn`                                              |
| Intent `followup`  | No write; recorded only                                                                |

Apply maps an action to writes and copies its `expected` onto each. An intent carries text only; the
stage validates it ([LLM boundaries](llm.md#intents-not-actions)) and fills in subject, expected
state, and `as: tolva`.

## Enforcement

The `Write` type and the pure steps (render, limit check, staleness) live in core; the writer lives
in the CLI, where the forge, git, and the run log are. Commands receive a read-only forge view; only
the writer holds the write methods, so a direct call fails to type-check.

## Migration

| Call site                        | Today                                                    | Becomes                                       |
| -------------------------------- | -------------------------------------------------------- | --------------------------------------------- |
| `verify/index.ts` `publish`      | `setStatus`, `upsertComment`, own `dryRun` branch        | `status`, `summary-comment` (expected head)   |
| `review/index.ts` `finish`       | `setStatus`, `createReview` with `withMarker`, own dedup | `status`, `review` (head, no review on it)    |
| `land/index.ts` `act`            | `updateBranch`, `addLabels` + `upsertComment`, `merge`   | `update-branch`, escalate batch, `merge`      |
| `revise/index.ts` `apply`        | `comment`, `updateBody` with a head marker               | `comment`, `pull-body` (expected head)        |
| `revise/push.ts` `pushRepair`    | `git push` after a local head check                      | `push` with a lease on the head               |
| `revise/pushed.ts`               | `comment`, `escalate` (`addLabels` + `upsertComment`)    | `comment`, escalate batch                     |
| `improve`, `learn`, `init`       | push, `createPullRequest`                                | `push`, `pull-open`                           |
| `issues.ts` `upsertIssues`       | `outboundText`, `markOwn`, fingerprint, `maxNew` guard   | `issue-create` / `issue-update`; limit table  |
| `hold.ts` `heldBy`               | Read by each snapshot                                    | Snapshots still read it; writer checks too    |
| `identity.ts`, `forge.ts`        | One credential per command, origin remote for pushes     | Resolved per write by `as`; pushes use it too |
| `core/outbound.ts`, `markers.ts` | Called by each command                                   | Called by the writer; readers keep `isOwn`    |

Order: the writer and the read-only view with verify and review first, then land and revise, then
the issue ledger, then the push sites with #158.

## Open questions

- Whether plain `comment` should stay: revise's per-pass notes could fold into one summary comment
  per pull request, leaving `answer` as the only write that adds a comment each time.
