# Scheduler

Every loop finds work; the scheduler decides what runs first and how much runs at once. Code finds
every candidate and orders it deterministically from policy; admission holds back what limits,
budgets, and rate limits do not allow; each admitted item runs as one [reconcile](reconcile.md) pass.
A model may reorder a short list code produced, never more ([bounded judgment](#bounded-judgment)).

```
triggers ──► loops propose ──► queue ──► order(items, policy, now) ──► admit ──► run ──► record
 events,      work items:       one per     tier, score, age (pure);     limits,    one        run log
 sweep        subject, kind,    subject     optional rank within a tier  budgets,   reconcile
              facts, cost       and kind                                 rates      pass
```

## Work item

What every loop proposes. A pure `propose` (`commands/operate/daemon/propose.ts`) returns the
enabled loops' items for what the sweep read; an item says what is worth doing, never how, and
carries no write. Work items, the tier table, and the pure `order` are in core (`flow/work-items.ts`, `flow/tiers.ts`, `flow/order.ts`).

| Field     | Example                                     | Notes                                                             |
| --------- | ------------------------------------------- | ----------------------------------------------------------------- |
| `id`      | `9f2c…`                                     | Fingerprint of kind, subject, and version; proposing twice merges |
| `repo`    | `tolva-dev/tolva`                           | `owner/name`                                                      |
| `subject` | `{ kind: pull, number: 154 }`               | A pull request, an issue, a spec, or the repository               |
| `kind`    | `merge`                                     | Below; fixes the tier, the resource it uses, and its limits       |
| `version` | `c3f8bb0…`                                  | Head SHA, issue revision, or default branch commit it is for      |
| `facts`   | `{ since, blocks: 2, waiting: person, … }`  | Inputs to priority only; never read by `decide`                   |
| `cost`    | `{ agentCalls: 1, minutes: 6, usd: 0.4 }`   | Estimate: the run log median for this kind and repository         |
| `source`  | `{ trigger: check-completed }` or the sweep | Why the subject was looked at                                     |

| Kind              | Proposed by                                      | Command                   | Uses                     |
| ----------------- | ------------------------------------------------ | ------------------------- | ------------------------ |
| `review`          | `review` loop, per open pull request             | `stage:review`            | Agent call               |
| `revise`          | `revise` loop, per open pull request             | `stage:revise`            | Worktree, agent call     |
| `merge`           | `land` loop, per open pull request               | `stage:land`              | Merge train, forge write |
| `record`          | `record` loop                                    | `quality:record`          | Forge write              |
| `learn`           | `learn` loop                                     | `stage:learn`             | Worktree, agent call     |
| `improve`         | `improve` loop                                   | `stage:improve`           | Worktree, agent call     |
| `decision`        | `decisions` loop                                 | `repo:decisions`          | Forge write              |
| `triage`          | `triage` loop, while an idea waits               | `repo:triage`             | Agent call               |
| `build-round`     | `build` loop, while a discussion is due a round  | `stage:build`             | Agent call               |
| `build-implement` | `build` loop, while a planned issue is untried   | `stage:build --implement` | Worktree, agent call     |
| `cases`           | `cases` loop, per open pull request              | `feature:cases --pr <n>`  | Worktree, agent call     |
| `promote`         | `promote` loop                                   | `feature:promote`         | Forge write              |
| `release`         | `release` loop, while a release is due or tagged | `stage:release`           | Agent call, forge write  |

The repository loops propose one item per repository, the pull request loops one per open pull
request. `stage:land` decides for a `merge` item whether to update the base, merge, or escalate;
`update-base`, `regenerate`, and `escalate` are the kinds the [train](#land-serialization) and the
tiers place those actions under. `verify` and `ledger` have tiers but no loop: Verify runs in the
repository's CI, and the ledger is `repo:ledger`.

`facts` are fixed fields, filled from the sweep and the run log (`commands/operate/daemon/facts.ts`):

| Fact       | Meaning                                    | Source                                                                                  |
| ---------- | ------------------------------------------ | --------------------------------------------------------------------------------------- |
| `since`    | When the subject started waiting on tolva  | When the pull request was opened                                                        |
| `blocks`   | Items that cannot move until this one does | Open pull requests whose latest `stage:land` result was `queued` behind it              |
| `waiting`  | `person` when a person asked or answered   | A `/tolva` command on the subject newer than the item's command's last run              |
| `deadline` | When a decision defaults                   | The earliest default deadline (topic `afterDays` after `since`) of open decision issues |
| `score`    | The loop's own score                       | Revise: 1 for others' pull requests (forks' too), 0 for tolva's own; Improve: its score |
| `risk`     | A recorded review risk level               | The newest review report of the pull request                                            |
| `hotspot`  | Improve: how hot the chosen candidate is   | The `hotspot` of the newest `stage:improve` result that has a `score`                   |

A `build-round` item always has `waiting: person`, since a round answers an owner. A
`build-implement` item is proposed only while a ready planned issue was not already tried at its
text and the clone's head, read from the run log
([choosing an issue](../stages/build/implementation.md#choosing-an-issue)). A `triage` item runs
while an idea is untriaged, or, to apply the owners' answers on triaged ideas, while a `/tolva`
command on an issue is newer than the last `repo:triage` run there. Applying answers calls
no model, but the item is admitted as agent work, so a spent `triage` budget delays the answers
too. A `cases` item is proposed for an open pull request only while the default branch has `goal`
or `invariant` features with claims no case names (or sets `features.propose: true`, to
[propose claims](../stages/verify/runtime.md#proposed-claims) for unclaimed behavior), the pull request is not a claim cases
proposal's branch in the repository (`tolva/claim-cases*`; a fork's branch named so still gets one), and the run log has no `feature:cases` run on it at its head (the
result names the head it read, also when a proposal for it is open), so each head is checked once. The command then drafts only for the features the change touches that no open
proposal covers ([drafted cases](../stages/verify/runtime.md#drafted-cases)), calling no model when
there are none. `cost` is the median of the same kind's recent runs in the repository (`limits/cost.ts`):
minutes from `command/run`, calls and cost from `agent/report` summed per run.

## One pass

1. **Collect.** Triggers and the sweep name subjects; each is read once and its loops propose.
2. **Merge.** Items with the same id merge their sources; a newer version supersedes an older one
   for the same subject and kind.
3. **Order.** A pure function sorts by tier, then score within the tier, then `since` (oldest first),
   then subject text, so the same queue always comes out the same way.
4. **Rank** (optional). Where policy enables it, a recorded `rank` result reorders within a tier.
5. **Admit.** Walk the order; start every item the limits below allow, skip the rest as `limited`.
6. **Run.** An admitted item is one reconcile pass: re-read, decide, compare, write. A `stale`
   outcome puts the subject back in the queue for the next pass, which reads it fresh.

Items of one subject keep the loop order (review, revise, land; record, learn, improve), because
Land reads the review status a review in the same pass writes. After every pass the daemon runs its
notify step over the run log ([notifications](../interfaces/decisions.md#notifications)); it is not a
work item and takes no admission.

The queue lives in memory. On restart it is rebuilt from the forge and the run log by one sweep;
losing it loses no work and causes no wrong write, because every item is re-read before it acts.

## Priority

Finish what is closest to done, then what others wait on, then new work.

| Tier                   | Items                                                                                 | Score within the tier       |
| ---------------------- | ------------------------------------------------------------------------------------- | --------------------------- |
| 1 Merge-ready          | `merge` of a verified head on the current base                                        | none (age)                  |
| 2 Unblocking           | `update-base` for the train head, `regenerate`, anything with `blocks > 0`            | `blocks`                    |
| 3 People waiting       | Answered decisions to apply, `/tolva` commands, Build rounds                          | none (age)                  |
| 4 Decisions defaulting | A decision whose `deadline` falls within `defaultingWindowHours`                      | time left                   |
| 5 Revise               | Failing heads within the revise round limit                                           | origin: external before own |
| 6 Verify and review    | New heads, then reviews of heads that passed the gate                                 | `risk`, then `score`        |
| 7 Improve              | One Improve candidate per repository; `triage`, `build-implement`, `cases`, `release` | `score`, then `hotspot`     |
| 8 Ledger               | Decisions, `record`, `learn`, and `promote`                                           | none (age)                  |

An item sits in the best-placed tier its kind or facts qualify it for: `blocks > 0` qualifies for
tier 2, `waiting: person` for tier 3, a `deadline` within the window for tier 4. `escalate` belongs
to tier 2, since it hands a stuck change to a person; `triage`, `build-round`, `build-implement`,
`cases`, and `release` to tier 7; a `decision` that is neither answered nor defaulting soon to tier 8.

Policy may move tiers up for its own repository: listed tiers come first, the rest keep the order
above (keys are the names in kebab case, `verify-review` for tier 6). Within a tier, repositories
take turns (round robin), so one busy repository cannot starve the others.

```yaml
# .tolva/config.yml on the default branch
scheduler:
  tiers: [people-waiting, merge-ready] # a team that answers fast and wants it acted on first
  defaultingWindowHours: 24
  rank: { improve: false, triage: false, methods: false, max: 10 } # bounded judgment, off by default
```

```yaml
# ~/.config/tolva/config.yml (owner)
scheduler:
  budget: # machine-wide, over every repository
    calls: 200 # per UTC day
    costUsd: 20
    monthly: { costUsd: 300 } # per UTC calendar month
agents:
  limits:
    subscription: { session: 80, weekly: 90 } # percent of a flat-rate plan's windows
```

## Concurrency and admission

One item per subject runs at a time: compare-and-set keeps parallel passes correct, but two passes on
one pull request only waste work. Beyond that, each resource has a limit.

The subject reservation is also a lock other processes see (`runtime/locks/subject.ts`). Every
`stage:*` command holds an advisory lock on its subject while it runs: `review`, `verify`, `revise`,
and `land` on their pull request, `build`, `improve`, `learn`, and `release` on the repository. The
lock is a file in the temp base (`subject-<hash>.lock`, created with `O_EXCL`) keyed by the subject
text the daemon reserves (`workSubjectText`), and records the holder's pid and start time. A command
whose subject another live process holds refuses, naming that pid; a lock whose holder is gone, or
whose pid now belongs to another process, is reclaimed. The daemon holds an item's subject lock
while the item runs, so the command it runs in its own process joins that hold (the lock is
re-entrant within a process), and an item whose subject a person's command holds is logged as `busy`
and left for a later pass.

| Resource                   | Limit                                  | Scope                     | Set in                                  |
| -------------------------- | -------------------------------------- | ------------------------- | --------------------------------------- |
| Merge train                | 1                                      | Repository                | Fixed ([Land](../stages/land.md))       |
| Agent calls                | 2                                      | Machine                   | Fixed                                   |
| Agent calls per runner     | 1                                      | Each agent runner         | Fixed                                   |
| Worktrees                  | `--jobs` (default 1)                   | Machine                   | Daemon flag                             |
| Forge-only items           | unlimited                              | Machine                   | Fixed                                   |
| Forge API rate limit       | [quota](#forge-quota), less a reserve  | Forge credential          | Owner `scheduler.quota.reserve`         |
| Open Improve pull requests | `improve.wip`                          | Repository                | Repository policy                       |
| Open Build implementations | `build.wip` (default 1)                | Repository                | Repository policy                       |
| Write rates                | [writes](writes.md#rate-limits)        | Repository and kind       | Owner config; policy may lower          |
| Model cost and time        | [budget](llm.md#budgets) per call, day | Call, repository and kind | Owner `agents.budget`; policy may lower |
| Model calls and cost       | unlimited                              | Machine, per day, month   | Owner `scheduler.budget`                |
| Subscription utilization   | unlimited                              | Each plan window          | Owner `agents.limits.subscription`      |

An agent item claims the first runner [agent selection](llm.md) would use, and a review every runner
its panel may use (reviewer and refuter), so agent items mostly run one at a time. Worktrees are
used by `revise`, `improve`, `learn`, `build-implement`, and `cases`; forge-only items are `record`,
`decision`, and `promote`.

Admission checks, in order: the hold, the subject lock, the resource limits, the forge quota, the
subscription ceilings, the budgets, and the write rate counters (`commands/operate/daemon/admission.ts`):

- **Hold.** Read once per repository per pass; it stops the kinds that change code, branches, or
  history (`revise`, `update-base`, `regenerate`, `merge`, `improve`, `learn`, `build-round`,
  `build-implement`, `cases`, `promote`, `release`).
- **Forge quota.** Every item calls the forge; an exhausted quota holds every item, and one inside
  the reserve holds every tier but the reserve tiers ([forge quota](#forge-quota)).
- **Subscription ceilings.** For items that call a model: a flat-rate plan window an agent last
  reported at or over the owner's ceiling for it (`agents.limits.subscription`, percent per window
  name: `session` for the 5-hour window, `weekly`, ...) holds them, `limited` with the window as the
  reason and its reset as `until`, until the window resets
  ([agent calls](run-log.md#agent-calls)). Any agent's window holds every agent item.
- **Budgets.** For items that call a model: the machine-wide daily budget, the machine-wide and
  the repository's monthly budgets (`scheduler.budget.monthly`, `agents.budget.monthly`, counted
  from this UTC month's reports, `monthly budget of $300 for the machine spent`), then the
  repository's and the kind's daily budgets, under the work its command's reports name as their `stage`: the
  item's kind, except `build-round`, whose rounds and plans report as `build`, so both admission
  and `stage:build` count `agents.budget.daily.kinds.build`. A `cases` item and every
  `feature:cases` run report as `cases`, so `agents.budget.daily.kinds.cases` limits them.
  USD counts metered calls only: a subscription call adds its calls but no cost.
  What remains today, summed from `agent/report` usage in the run log, is compared with the item's
  `cost`: an item is held back once the day's budget is spent, or when its estimate does not fit in
  what is left; without an estimate only the first applies. The per-call budget
  ([`agents.budget`](llm.md#budgets)) still ends a running call as `failed`.
- **Write rates.** The rate a `decision` item's issue would exceed.

A repository's `agents.budget` and `writes.limits` are read from its clone. An item that is not
admitted is `limited` with the limit that stopped it, the same outcome the
[writer](writes.md#recording) uses: deferred, not an error, retried on the next pass. It is recorded
when its reason changes, not every pass, as a `work/limited` event and a `limited` log line; a
`quota` limit carries `until`, the quota's reset.
`revise.attempts` and the Improve cooldown are not limits: the loops stop proposing when they are
reached. The cooldown covers both an improvement closed unmerged and a candidate whose fix agent
declined or was blocked (an `improve/declined` event in the run log), so a pass never spends an
agent call on signals the agent already turned down.

## Forge quota

The forge's API rate limit is shared by every loop, command, and repository that uses one
credential, so it is admitted like a budget rather than discovered as a failure. The forge plugin
normalizes what each answer reports into the forge's `quota()` ([providers](../interfaces/providers.md));
commands run in the daemon's process, so what they spend is seen by the next admission.

- **Reserve.** The owner keeps `scheduler.quota.reserve` (default 0.1) of each credential's limit for
  the reserve tiers: merge-ready, unblocking, and people waiting (`reserveTiers`, core
  `limits/quota.ts`). Once `remaining` is at or below `limit × reserve`, items of the other tiers are
  `limited` with reason `quota` until the window resets.
- **Pause.** Once `remaining` is 0, every item is `limited` with reason `quota`, and the sweep leaves
  out the repositories whose credential is exhausted (a `limited` log line with `until`) instead of
  failing on them. A quota whose `resetAt` has passed holds nothing back; the next answer refreshes it.
- **Shared.** A quota is keyed by credential (an app installation, a user token's source), so
  repositories under one installation pause together and others go on.

```yaml
# ~/.config/tolva/config.yml (owner)
scheduler:
  quota: { reserve: 0.1 } # share of each credential's rate limit kept for the reserve tiers
  deadlines: { review: 60, improve: 180 } # minutes before a running item counts as stuck
```

## Stuck work

Each running item has a deadline: `scheduler.deadlines.<kind>` minutes, else two hours for kinds that
call a model or use a worktree and half an hour for the rest (`commands/operate/daemon/deadlines.ts`).
An item still running past it is reported once, as a `work/stuck` event and a `stuck` log line, and
the queue stops waiting for it, so the pass, and a drain, end by the deadline at the latest. Commands
run in the daemon's process and cannot be killed, so a stuck item may still write: its subject and
resources stay reserved (`Reservations` in `running.ts`, kept across passes) until it settles, and no
later pass starts another item on that subject or in that merge train meanwhile. A stuck item that
finishes later is logged as usual and frees them.

Each sweep refreshes the clone and removes the worktrees a crashed run left in it
(`commands/operate/daemon/worktrees.ts`). Every temporary checkout (`<temp base>/run-<pid>/<dir>/tree`,
[storage](#storage)) has an `owner.pid` marker beside it naming the pid and start time of the process
that uses it; the sweep removes one, with its directory, only once that process is gone or its pid
belongs to a process started later (or it has no marker, from an older run), and entries whose
directory is gone. A worktree a live run owns, a stuck item's included, is never removed; nor are the
clone, locked worktrees, or checkouts tolva did not make.

## Shared clones

Each repository has one clone the daemon and every command it runs share
(`commands/operate/daemon/clone.ts`). Git takes its own short lock on each ref a fetch updates and
fails when another fetch moved the ref meanwhile, so concurrent fetches into one clone failed with
`cannot lock ref`. Every fetch and ref update tolva makes goes through `fetchOrigin`
(`runtime/git/fetch.ts`), which holds the clone's ref lock: in the process first (a keyed mutex),
then across processes (`tolva-refs.lock` in the git directory, with the same pid and start-time
reclaim as the subject locks). A fetch that fails is thrown, never swallowed; only a ref origin does
not have (a history branch not pushed yet, a release tag) is no error.

- **One fetch per pass.** The sweep fetches every branch of the clone once and resets it to the
  default branch. The commands the daemon runs in it carry `TOLVA_PASS_FETCHED`, so they fetch only
  refspecs that map other refs (pull request heads, tags), not branches again.
- **The base, once.** A command resolves the base branch to its commit right after fetching it and
  passes that commit on (policy, checkouts, merge bases, tool runs), never `origin/<base>` again,
  so a later fetch cannot change the base halfway through a command.
- **Cleanup.** Each sweep removes `refs/tolva/pull/<n>` and `refs/tolva/revise/<n>` of pull requests
  no longer open, and local `tolva/*` branches merged into the default branch (`tolva/history` and a
  branch a worktree has checked out are kept), logged as a `pruned` line. After a pass in which no
  item still runs, the daemon releases the repository plugin revisions it materialized
  ([trust](../interfaces/modules.md#trust)), their scratch copies and maps.
- **One daemon.** `operate:daemon` takes `daemon.lock` beside its status file and refuses to start
  while another live daemon holds it; a lock a crashed daemon left is reclaimed.

## Storage

tolva cleans up after itself instead of relying on the operating system (`runtime/storage/`).

- **Managed temp root.** Every temporary directory tolva makes (worktrees for review, revise, and
  attempts, scratch indexes, tool scratch, package smoke, differential inputs, remeasure reports,
  plugin revisions, agent prompt files) comes from `tempDir(prefix)` and sits under this process's
  run directory: `<base>/run-<pid>`, where the base is `$TOLVA_TMP`, else `tolva-<uid>` in the
  system temp directory. The run directory is removed when the process exits, and on SIGINT or
  SIGTERM when nothing else handles the signal; the daemon handles both to drain, so its run
  directory goes once it has drained and exits, and a second signal ends it at once. Each run
  directory has an `owner.json` with its process's pid and start time. At start, and on every daemon
  sweep, run directories whose process is gone, or whose pid now belongs to a process started later,
  are removed; one a live process owns is kept however old it is, and never the process's own. A run
  directory without an owner file (from an older version) is also removed once untouched for
  `storage.temp.maxAgeHours` (24). Lint forbids `mkdtemp` and `os.tmpdir()` outside the helper
  (tests and fixtures excepted).
- **Disk budgets.** The owner config's `storage` gives the tool cache, the release-date cache, and
  the recordings a size and an age limit (defaults 1024 MB and 30 days, 64 MB and 30 days, 4096 MB
  and `runLog.retentionDays`). Pruning removes entries not written within the age limit, then, once
  a store is over its size, the least recently written until it is at 90% of it (a tool cache hit
  counts as a write), so the store stays under its limit until the next prune instead of at it. Clones
  of repositories no longer in `repositories` are removed unless `storage.clones.keepUnlisted`, and
  never while `repositories` is empty, nor while another live daemon uses the clone (its
  `.git/tolva-owner.json` names that daemon's pid and start time). The run log's payloads shrink by `runLog.retentionDays`
  ([retention](run-log.md#retention-and-privacy)); its size is reported with the other stores.
- **When.** The daemon sweeps stale run directories before every sweep, and enforces every budget on
  its first sweep and then hourly; a timer runs the same step every 15 minutes between sweeps, so a
  pass that runs for hours holds no prune back, and one step runs at a time. `operate:prune` does
  the same at once, or lists it with
  `--dry-run`. What a prune removed is logged as a `storage` line and recorded as a
  `storage/pruned` event (repository `*`); `operate:status` and `repo:doctor` show each store's
  disk use against its limit and that last prune.

## Status and drain

The daemon keeps its status in memory and writes it to a status file
(`$TOLVA_DAEMON_STATUS`, else `$XDG_STATE_HOME/tolva/daemon.json`, `runtime/daemon/status-file.ts`)
on every start, finish, stuck item, and pass, and as a heartbeat every 30 seconds: its pid and
state (`running`, `draining`, `stopped`), the loops and flags, the passes, the last pass and the
error count, the queue of the current pass, the running and stuck items with their deadlines, the
limited items and why, and the quota of each credential it used. `operate:status` reads it and adds
today's budgets from the run log; `--health` serves it at `/status`.

On SIGTERM or SIGINT the daemon drains: it starts no item and lets the running ones finish or pass
their deadlines, so the wait is bounded. It then writes the status `stopped`, with the stuck items
that have not settled, logs them in a `stopped` line, and exits, ending those items with the process
rather than hanging on them. A second signal ends it at once. `operate:daemon --drain` sends the
running daemon (the pid in the status file) SIGTERM and waits until it has exited, at most
`--timeout` seconds (default three hours), then reports the stuck items from the status file.

**Self-update** (`--self-update`, opt-in) drains the same way, from inside: before a sweep, at most
every 15 minutes, the daemon looks for newer code of its own (the default branch of the checkout it
runs from, when that checkout is of a configured repository and has no local changes or commits;
or a later release of the installed package), and when it finds some it starts no item, lets the
running ones settle, moves the code (fast-forward, then the new commit's `daemon.rebuild` steps
for what changed; or the registry's install command), and starts again on it: exit code 75 for a
supervisor, or a detached successor without one. A failed step moves the checkout back and the
daemon restarts on the old code without trying that target again.

**Supervision.** `operate:daemon --install-service` writes a systemd user unit (Linux, WSL) or a
launchd agent (macOS) that restarts the daemon when it exits other than cleanly, with the PATH and
tolva's location variables in the unit and secrets only in the owner's environment file. The
status names the `supervisor` (from `TOLVA_SUPERVISOR`, which the unit sets, or systemd's
`INVOCATION_ID`).

**Exit.** Every daemon records `daemon/exit` with its reason as it ends (`signal`, `once`,
`update`, `error`); an error nothing caught is recorded, notified, and exits 1. A daemon that died
without saying so (a kill, out of memory) is recorded as `crashed` by the next one at start, from
the status file it left. `error` and `crashed` notify the owner.

## Triggers

A trigger only says "look at this subject"; what to do comes from reading it.

| Event                          | Seen by                                                 | Subjects queued                                                                |
| ------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------------ |
| New or updated pull request    | Pull list polled by `updated_at`, with ETags            | That pull request (`new-head` or `pull-updated`)                               |
| Check suite or status finished | Statuses and check suites of each open head, with ETags | That pull request (`check-completed`)                                          |
| Comment with `/tolva`          | Comments since the last poll                            | Its pull request (`command`)                                                   |
| Comment on an issue            | Comments since the last poll                            | `build-round`; with `/tolva`, `decision` and `triage` (`command`)              |
| Merge to the default branch    | Default branch head, with an ETag                       | `record`, `promote`, `build-implement`, `release`, and the train's last queued |
| Periodic sweep                 | `--interval`                                            | Every open subject of every loop                                               |

The daemon polls between sweeps (`--poll`, default 60 seconds) through the forge's optional
[`changes`](../interfaces/providers.md) capability; a 304 costs no rate limit, so an idle repository
costs a handful of free requests per poll. A pass started by triggers sweeps only the repositories
they name and runs only the items whose subjects they name, each with the trigger as its `source`.
The first poll takes a baseline, and the poll before each sweep only moves the cursors. The sweep
recovers anything an event missed, so events only make passes sooner. `/tolva` comments are kept in
memory for a week for `waiting`; a restart forgets them, which only delays the subject to its tier.
Webhooks, where a public endpoint exists, feed the same triggers: `--webhook <[host:]port>`
(127.0.0.1 unless a host is named) takes the deliveries of every forge with a
[`webhook`](../interfaces/providers.md) intake whose secret the owner configured, refusing to start
when none is. A delivery no intake claims is 404, one without the secret 401 (checked before the
body is read; bodies over 5 MiB are 413), and every verified one 202. Its triggers are kept for the
repository when the daemon tracks it and end the wait between polls at once, so the pass over the
subjects they name runs without asking the forges; polling and the sweep go on as before and
recover any delivery that was lost, so `--poll 0` with webhooks is safe.

While polls or webhooks feed triggers, a sweep leaves a pull request item that already ran to an
answer (exit `ok` or `negative`) on the same head and the same default branch head
(`operate/daemon/settled.ts`): a new head, finished checks, a comment, or a merge triggers it, so
rerunning review, revise, and land on every idle sweep only spent forge calls. A `waiting: person`
item always runs, a triggered pass never leaves one, and an answer older than an hour runs again as
the sweep's fallback. The record is in memory, so a restart runs every item once. With `--poll 0`
and no webhooks the sweep is the only source, and it runs every item.

## Land serialization

Each repository has one merge train: its land-eligible pull requests (verified, allowed by a land
rule) in priority order. Only the head of the line gets `update-base`; the others wait as `queued`
(with `ahead`). When the head merges, the next one is updated, verified again, and merged. Updating
every behind pull request at once starts a CI run for each, and all but one are behind again after
the first merge. A head that leaves eligibility (fails, needs a decision, conflicts) leaves the
train and the next one moves up; it rejoins at its age when it is eligible again.

`stage:land` reads the train itself, only for a behind pull request, from the other open pull
requests a land rule allows that are verified or being verified again; its order is `order` over
`merge` and `update-base` items. A member being verified again on the current base (CI or
`tolva/verify` pending while it is not behind, including when the forge reports it blocked on its
running required checks or has not computed it yet) is in flight and counts as a `merge`, so an
older pull request that becomes eligible meanwhile is queued behind it instead of being updated as
well.

## Bounded judgment

Some orders are judgment, not arithmetic: which of several equally pressing rules matters most for
this product's purpose. A read-only task kind `rank` may reorder a list code built:

- **Input.** At most `scheduler.rank.max` (default 10) candidates from one tier, or one tie, with
  their facts, plus the purpose. Code picks the list; the model sees only those items.
- **Result.** `{ order: id[], reasons: { id, reason }[] }`. Code checks that `order` is exactly the
  input ids; anything else, a timeout, or `blocked` fails the call and the deterministic order stands.
- **Effect.** The result is recorded (`rank/result`) against the digest of its input (the use, the
  purpose, the candidates and their facts) and read back as a fact, like a verdict: by the pass that
  asked, once recorded, and by every later pass with the same input, which calls nothing. The order
  function stays pure. It never adds or drops an item, crosses a tier, changes admission, or touches
  a verdict, finding, or decision.
- **Policy.** Each use is off until `scheduler.rank.<use>` enables it, and runs under its own budget:
  the task kind `rank` in `agents.budget` (`kinds.rank` per call, `daily.kinds.rank` per day).

| Use       | Candidates                                            | Facts given                                           |
| --------- | ----------------------------------------------------- | ----------------------------------------------------- |
| `improve` | Top Improve candidates with tied pressure             | Purpose qualities, indicator, signal summary, hotspot |
| `triage`  | Untriaged issues and ideas waiting for a first look   | Purpose, titles, bodies, labels                       |
| `methods` | Optional model methods beyond what selection requires | The review's `risk`, change facts                     |

`stage:improve` sends the eligible candidates tied on pressure (status and weight) at the top, up
to `max`. Its own choice (`commands/stage/improve/select.ts`) is its score: status, weight,
severity, deterministic fixer, signal count; one candidate per pass, under WIP, cooldown, and
module budgets. **Hotspots** only break ties: between candidates with the same score, the one whose
signals are in the hotter file goes first. A candidate's `hotspot` is the highest
[hotspot score](metrics-engine.md#history) (0 to 100, complexity × churn over the last 180 days at
the base) among the files its signals are in, over non-test, non-generated files, read only when an
active module reads the history (`metrics`) and absent without the engine. It never lifts a
candidate over a better score, never makes one eligible, and is recorded in the `stage:improve`
result, so the daemon orders Improve items of equal `score` across repositories by it. `repo:triage` sends the untriaged ideas, oldest first, up to `max`, by title,
labels, and the start of the body; it then triages the first `triage.perRun` (default five) of that
order. The rank call itself is `runtime/rank/`. For `methods`,
[selection](../stages/verify/selection.md) still decides what is required; `rank` would only order
the optional methods, and no command reads the switch.
