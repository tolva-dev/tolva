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

| Kind                 | Payload                                | Expected state                                      | Same write twice     | While held |
| -------------------- | -------------------------------------- | --------------------------------------------------- | -------------------- | ---------- |
| `comment`            | body                                   | Head, when the comment is about one                 | A second comment     | Allowed    |
| `summary-comment`    | marker name, body                      | Comment revision                                    | Updates in place     | Allowed    |
| `answer`             | body (`/tolva <verb> …`)               | Decision version                                    | A second comment     | Allowed    |
| `label`              | add, remove                            | Current labels                                      | No-op                | Allowed    |
| `status`             | sha, context, state, description       | sha is still the head                               | Overwrites           | Allowed    |
| `check-run`          | sha, name, conclusion, title, summary  | sha is still the head                               | Updates by sha, name | Allowed    |
| `review`             | commit, body, inline comments          | Head equals commit; no tolva review on it           | Skipped              | Allowed    |
| `issue-create`       | role, fingerprint, title, body, labels | No open issue with the fingerprint and role label   | Becomes an update    | Allowed    |
| `issue-update`       | number, title, body, labels to add     | Body revision                                       | No-op when equal     | Allowed    |
| `issue-close`        | number, reason                         | Open; fingerprint no longer reported                | No-op                | Allowed    |
| `discussion-summary` | number, summary, round, spec revision  | Body revision and labels                            | No-op when equal     | Allowed    |
| `pull-open`          | branch, base, title, body              | No open pull request from the branch                | Becomes `pull-body`  | Stopped    |
| `pull-body`          | number, body                           | Head                                                | No-op when equal     | Stopped    |
| `push`               | branch, commit                         | Remote branch at the expected SHA, or absent if new | No-op when equal     | Stopped    |
| `update-branch`      | number                                 | Head and base                                       | No-op                | Stopped    |
| `merge`              | number, sha, title                     | Head equals the verified SHA; required checks green | Fails: closed        | Stopped    |

Commits stay local work in a temporary worktree; the write is the push. `check-run` succeeds
`status` where the GitHub App is installed: it also carries annotations, one per finding that names
a line (path, line, severity, and the check as its title, blocking findings first), kept to the
forge's `limits.annotations` (GitHub: 50). The forge updates its own run with the name on the head
in place; since annotations can only be appended to a run, a run that already has some is
superseded by a new one, and gates read the latest run per name.

Markers a kind needs are named in its payload, never written by the caller: an issue write may carry
a `decision` mark, and `pull-open` an `improve` marker (the rule and fingerprints `stage:learn` reads
back). An `issue-update` with a `decision` and no body is marker-only: once the writer has re-read
the issue, it rewrites the decision marker in that body in place and leaves everything else as people
left it, so recording a decision's resolution never re-renders the question.
`discussion-summary` works the same way for a Build discussion: the writer re-reads the idea's body
and replaces only the running summary between `<!-- tolva:discussion round=<n> spec=<revision> -->`
and `<!-- tolva:discussion-end -->` (or puts it first), so the person's text around it is never
re-rendered; only the summary goes through the outbound rendering.

`pull-open` searches for an open pull request from the branch just before performing; when one is
open, it updates that pull request's body instead of opening another.

## Expected state

A write carries the same `Expected` facts as a reconcile action (head, base, labels), plus `ref` (a
remote branch SHA) and `revision` (a digest of the comment or issue body tolva last wrote). Just
before performing, the writer re-reads only those facts, once per subject per batch, and drops the
write as `stale` when one differs; the subject is queued for another pass.

Where the forge can check atomically, the expected value is passed through, so a change between the
re-read and the write fails the write instead of racing it: `merge` sends the head SHA,
`update-branch` sends `expected_head_sha`, and `push` uses `--force-with-lease=<branch>:<sha>` (an
empty SHA when the branch must not exist yet). The writer does not re-read `ref`; the lease checks it
atomically, and a rejected lease is `stale`. `revision` is compared for issues, whose body the writer
re-reads; a summary comment is found by its marker and carries the head instead. A write with no
expected facts is allowed only for `comment`, `answer`, `issue-create`, which the fingerprint search
guards, and `pull-open`, which the open pull request search guards.

A command proposing a branch (`stage:improve`, `stage:learn`, `repo:init`) reads where the remote
branch is (`git ls-remote origin`, or null when it is absent) and pushes with a lease on that, so a
branch someone moved since is never overwritten. `quality:record` leases on `tolva/history` as it was
fetched before the new entry was built on it.

A batch (an escalation is `label` then `summary-comment`) runs in order and stops at the first write
that is not applied, so a later write never acts on a world the earlier one found moved. An applied
`label` write carries its change into what the rest of the batch observes, so Land's
`label` → `merge` → `label` batch clears the progress label it set without a second read.

A `label` write removes before it adds, so swapping one progress label for another never shows
both. Labels tolva defines (`labelDefinitions` in core: the progress labels and
`tolva:needs-human`) are created with their color and description first, through the forge's
optional `ensureLabels`, a write method; a forge without it lets adding a missing label create it
with its default look.

## Identity

| `as`     | Credential                                                    | Used for                   |
| -------- | ------------------------------------------------------------- | -------------------------- |
| `tolva`  | The GitHub App installation token, else the user token (#155) | Every kind except `answer` |
| `person` | The owner's own token (`gh auth`, `GH_TOKEN`); never the App  | `answer` only              |

Pushes use the same credential as API writes, so the App is the pusher and the author (#158). The
forge supplies a `pushTarget`: the repository's URL with no credential in it, and the username and
token for the resolved identity (the App installation token when acting as the App, the user token
otherwise). The writer's push passes the token only in the environment of that one `git push`, to a
credential helper set through `GIT_CONFIG_COUNT` that reads it from there; it is never in an
argument, a URL, a config file, the run log, or `process.env`, so agents and other subprocesses
never receive it. A forge without `pushTarget` (the test fakes) pushes to `origin` with git's own
credential. Commits tolva makes before a push are authored by the App's bot user when acting as the
App, and by `tolva` otherwise.
`check-run` needs the App with `checks: write`: the forge offers `setCheckRun` only then, and
otherwise the writer posts the write as a `status` (context = name, state = conclusion, description
= title) and records it as one. A pending check run stays in progress. An `answer` is a
person's [decision](../interfaces/decisions.md#channels) posted by `tolva decide` or the web UI: it carries no tolva marker, and the writer
refuses it when the only credential is the App, because App comments never count as answers. No
intent can produce a `person` write.

## Outbound text

The writer renders every text field: comment and review bodies, inline comments, issue and pull
request titles and bodies, status descriptions, check-run summaries, and merge titles. Rendering is
[text that leaves the machine](../interfaces/agent-contract.md#text-that-leaves-the-machine): `outboundText`
removes HTML comments, turns mentions into code spans, and truncates to the field limit (status
description 140, titles and check-run titles 200, bodies and check-run summaries 60,000, annotation
messages 4,000). It does this only in prose: code is left as written, so a `suggestion` block keeps
its `@Override` and inline code keeps its `@dataclass` (see [code in outbound text](#code-in-outbound-text)).
Then it appends the markers the kind needs from
`markers.ts`: the summary marker, the issue fingerprint, the head a revise comment is bound to (or blocked on), the
review's patch marker, and `ownMarker` on all of them except `answer`. Callers name a marker; they
never write `<!-- tolva:` themselves, so no path can forge or forget one.

Model text reaches a payload already shaped per field: stages compose from the report
`renderReport` returned, whose fields are cut to their own limits and kept on one line where a
table or a list needs it ([text that leaves the machine](../interfaces/agent-contract.md#text-that-leaves-the-machine)).
The writer's pass is the one that defangs mentions, so nothing is wrapped twice; Improve's agent
notes reach GitHub only through the `pull-open` body render.

### Code in outbound text

`outboundText` reads the text in one linear pass (no backtracking patterns, so untrusted input
cannot make it slow) and splits it into prose and code:

- **Fenced blocks**: backtick or tilde fences of three or more, indented at most three spaces, with
  any info string (`suggestion` included; a backtick fence's info string holds no backtick), closed
  by a fence of the same character at least as long. An unclosed fence runs to the end, as on
  GitHub. A line that may start an HTML block (it starts with `<`, or ends a comment) opens no fence
  until the next blank line, because GitHub would not read one there.
- **Inline code spans**: a backtick run of any length closed by the next run of the same length on
  the same line. Once a run is left unpaired, or HTML or a link destination holding a backtick
  could make GitHub pair runs differently, spans are no longer trusted until the next blank line;
  a mention there is wrapped in a run longer than any in the block, or in `<code>` after HTML,
  where backticks may be plain text.

Code is left untouched, HTML comments included (GitHub shows them as text there), except tolva's
markers: `<!-- tolva:` is removed from code too, because readers look for it in the raw text. An
inline span that holds one is dropped. Prose loses every HTML comment, an unterminated one up to
its block's last newline, so a fence after it still starts a line. When the text is cut to its
limit, a code span or a wrapped mention is dropped whole rather than cut, so nothing after the cut
turns back into prose; a fenced block may be cut, since an unclosed fence stays code.

The rules lean safe: where tolva cannot tell code from prose the way GitHub would, it treats the
text as prose, so the worst case is a wrapped mention inside code, never a live one.

One exception skips `outboundText` but not the markers: a registered update bot's rebase request is
`verbatim`, because the mention (`@dependabot rebase`) or the checkbox comment in the bot's own pull
request body (Renovate's `rebase-check`) is the request. It comes from the bot plugin, never from a
model or a person.

## Hold

An open `tolva:hold` issue stops the kinds marked "Stopped": every write that changes code, branches,
or history. Reports, labels, and the ledger continue, as in [reconcile](reconcile.md#hold). `decide`
still turns held actions into `none`; the writer's check is the backstop for commands that are not
reconcile loops yet, and it is read once per batch. A held write is recorded as `held`.

## Rate limits

Limits are counted per repository and kind from the run log's `write` events, so a restart does not
reset them; without a run log (a plain CLI run) the writer counts only the writes of its own run. An
`applied` write counts, and a `dry-run` write counts within its own run. They live next to the model
[budgets](llm.md#budgets) in the owner config and share their counters and reporting; repository
policy may lower a limit, never raise it. The [scheduler](scheduler.md#concurrency-and-admission)
reads the same counters before it starts an item.
Model intents are screened before they become writes
([intents](../interfaces/agent-contract.md#intents)): a report's `comment` intents are capped at
the `comment` limit, since they share one subject, head, and source, and the kinds that are only
recorded keep per-report caps in `screenIntents`.

| Limit            | Counts                                                                 | Default |
| ---------------- | ---------------------------------------------------------------------- | ------- |
| `issue-create`   | `issue-create` writes in this run                                      | 1       |
| `decision-issue` | `issue-create` writes with role `decision`, per repository per UTC day | 1       |
| `comment`        | `comment` writes on the same subject, head, and source, ever           | 1       |

```yaml
# ~/.config/tolva/config.yml, or .tolva/config.yml to lower them
writes:
  limits: { issue-create: 1, decision-issue: 1, comment: 1 }
```

A limited write is recorded as `limited` with the limit in its reason and deferred to a later pass;
it is not an error, and the batch stops there like any write that is not applied. The ledger keeps
its planner guard (`maxNew`); a create the writer limits is reported `deferred`. "None while one is
open for the subject" is the fingerprint search's job, not a counter. `repo:decisions` gives its
creates `role: decision`. The other kinds are bounded elsewhere, not by a counter: `push` by the
revise round limit (`revise.attempts`), `merge` by the train, `status` and `check-run` by being one
per head and name (overwritten or updated), and `pull-open` by the open pull
request search (one per branch, so one per rule, plan, or planned issue) and the `improve.wip` and
`build.wip` caps on open tolva pull requests. A limit on any kind stops its batch, so a `push` then `pull-open` proposal
stops at whichever write is limited.

## Dry run

With `--dry-run` the writer runs render, hold, limit, and compare against the real forge, and skips
only perform. Each write ends as `dry-run` with its rendered payload, and `effects` shows it with
`applied: false`. Commands stop branching on `dryRun` themselves: a reconcile pass on `--dry-run`
still re-reads and applies its action against a writer that performs nothing, and reports the pass as
`planned`. Local work that only prepares a write is not run: Revise does not build its repair in a
temporary worktree on a dry run, so its `push` is shown as planned without a commit, and
`stage:improve`, `stage:learn`, and `repo:init` show their `push` and `pull-request` as planned
without fixing or committing. `repo:decisions` sends its writes to the writer on a dry run too.

## Notifications

A [notification](../interfaces/decisions.md#notifications) leaves the machine too, but it is not a
write: it goes to the owner's own channels (a webhook, Slack), never to the forge, carries no
marker, and changes nothing a reconcile reads. So it skips the writer: no identity, hold, rate
limit, or compare-and-set applies, and it adds no `write` event. The daemon's notify step
(`cli/src/runtime/notify/`) records a `notification` event per item and channel directly, with
`sent` or `failed`, and those events are its dedupe and its retry count. On `--dry-run` it logs
the message and neither sends nor records.

## Recording

Each write produces one `write` event in the [run log](run-log.md): subject, kind, `as` and the
resolved identity, expected and observed facts, the outcome, the forge reference (URL or SHA), the
rendered payload, and its source. The command envelope's `effects` are built from these events, so
the output and the log cannot disagree; they keep the kinds commands reported before the writer
(`summary-comment` shows as `comment`, `pull-body` as `body`, `pull-open` as `pull-request`, the
issue kinds as `open-issue`, `edit-issue` (also `discussion-summary`), and `close-issue`; `repo:init` reported `open-pr` before). Tokens and thrown errors never reach an event; a command that fails
when a write fails rethrows the error from the record.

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

| Source              | Becomes                                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| Reconcile `merge`   | `merge`, with the action's expected head                                                                   |
| `update-base`       | `update-branch`                                                                                            |
| `escalate`          | `label` (`tolva:needs-human`, progress label removed) then `summary-comment`                               |
| Land `label`        | `label`: the [progress label](reconcile.md#progress-labels) swap, labels expected                          |
| Land step           | Its progress `label` first when the labels do not show it, then the step's writes                          |
| `revise`            | `push` (lease on the head) then `comment`, or `comment` / `pull-body` for text repairs                     |
| `ledger`            | `issue-create`, `issue-update`, `issue-close` by fingerprint                                               |
| Build round         | `discussion-summary` (body revision expected) then `comment`                                               |
| Build `spec` answer | `label` (`tolva:spec-approved`; or `tolva:parked` for `tolva:discussing`) or `issue-close`, then `comment` |
| `verify`, `review`  | `check-run` and `summary-comment`; `check-run` and `review`                                                |
| Intent `comment`    | `comment` on the task's pull request, expected head = the task's head                                      |
| Revise, blocked     | `label` (`tolva:needs-human`) then `comment` with the blocked marker, no `push`                            |
| Intent `decision`   | `issue-create` with the decision role, when no pull request fits                                           |
| Intent `suppress`   | `push` and `pull-open` from `stage:learn`                                                                  |
| Intent `followup`   | No write; recorded only                                                                                    |

Apply maps an action to writes and copies its `expected` onto each. An intent carries text only; the
stage validates it ([LLM boundaries](llm.md#intents-not-actions)) and fills in subject, expected
state, and `as: tolva`.

## Enforcement

The `Write` type and the pure steps (render, limit check, staleness) live in core
(`packages/core/src/writes/`); the writer lives in the CLI (`packages/cli/src/runtime/writer/`), where
the forge, git, and the run log are. Commands receive a read-only forge view; only the writer holds
the write methods, so a direct call fails to type-check. A command opens its forges, hands them to
`writeAccess`, and keeps only the returned `view` (a `ForgeView`, with the write methods and
`pushTarget` stripped at run time too) and `writer`. Lint backs this up for the forges a command
still holds before it calls `writeAccess` (`quality:fix`, `quality:record`, and the daemon read
through them): outside `runtime/writer/`, a call to any method in `forgeWriteMethods` or a
`git(…, ['push', …])` fails `pnpm lint`.

## Migration

| Call site                        | Today                                                     | Becomes                                       | Status                              |
| -------------------------------- | --------------------------------------------------------- | --------------------------------------------- | ----------------------------------- |
| `verify/index.ts` `publish`      | `setStatus`, `upsertComment`, own `dryRun` branch         | `check-run`, `summary-comment` (head)         | Done                                |
| `review/index.ts` `finish`       | `setStatus`, `createReview` with `withMarker`, own dedup  | `check-run`, `review` (head, no review on it) | Done; the dedup stays in its reader |
| `decide/index.ts` `post`         | `comment` through the person's forge, own `dryRun` branch | `answer` as `person`                          | Done                                |
| `land/index.ts` `act`            | `updateBranch`, `addLabels` + `upsertComment`, `merge`    | `update-branch`, escalate batch, `merge`      | Done                                |
| `revise/index.ts` `apply`        | `comment`, `updateBody` with a head marker                | `comment`, `pull-body` (expected head)        | Done                                |
| `revise/push.ts` `pushRepair`    | push after a local head check                             | `push` with a lease on the head               | Done                                |
| `revise/pushed.ts`               | `comment`, `escalate` (`addLabels` + `upsertComment`)     | `comment`, escalate batch                     | Done                                |
| `issues.ts` `upsertIssues`       | `outboundText`, `markOwn`, fingerprint, `maxNew` guard    | `issue-create` / `issue-update`; limit table  | Done for `repo:ledger`; guard kept  |
| `decisions/apply.ts`             | `createIssue`, `updateIssue`, `comment`, `addLabels`      | issue writes, `comment`, `label`              | Done; marker-only `issue-update`    |
| `improve`, `learn`, `init`       | push, `createPullRequest`                                 | `push`, `pull-open`                           | Done                                |
| `quality:record`                 | push of `tolva/history`                                   | `push`                                        | Done; needs a forge credential      |
| `hold.ts` `heldBy`               | Read by each snapshot                                     | Snapshots still read it; writer checks too    | Done                                |
| `identity.ts`, `forge.ts`        | One credential per command, origin remote for pushes      | Resolved per write by `as`; pushes use it too | Done                                |
| `core/outbound.ts`, `markers.ts` | Called by each command                                    | Called by the writer; readers keep `isOwn`    | Done for the migrated commands      |

Order: the writer and the read-only view with verify and review first, then land and revise, then
the issue ledger, then the push sites with #158 and decision issues with the marker-only
`issue-update`. Every write a command makes now goes through the writer.

## Open questions

- Whether plain `comment` should stay: revise's per-pass notes could fold into one summary comment
  per pull request, leaving `answer` as the only write that adds a comment each time.
