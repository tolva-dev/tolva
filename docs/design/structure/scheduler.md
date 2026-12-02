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

What every loop proposes. A pure `propose(snapshot, policy, now)` per loop in core returns items;
an item says what is worth doing, never how, and carries no write.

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

| Kind                        | Proposed by                        | Uses                     |
| --------------------------- | ---------------------------------- | ------------------------ |
| `verify`                    | Verify loop                        | Worktree, CI             |
| `review`                    | Review loop                        | Agent call               |
| `revise`                    | Revise loop                        | Worktree, agent call     |
| `update-base`, `regenerate` | Land loop                          | Merge train              |
| `merge`, `escalate`         | Land loop                          | Merge train, forge write |
| `decision`                  | Decision resolution                | Forge write              |
| `improve`, `learn`          | Improve, Learn                     | Worktree, agent call     |
| `ledger`, `record`          | Issue ledger, record               | Forge write              |
| `triage`, `build-round`     | [Issues](issues.md)                | Agent call               |
| `build-implement`           | [Build](../stages/build/README.md) | Worktree, agent call     |
| `promote`                   | Feature promotion                  | Forge write              |

`facts` are fixed fields: `since` (when the subject started waiting on tolva), `blocks` (items that
cannot move until this one does), `waiting` (`person` when a person asked, answered, or authored the
change), `deadline` (a decision default), `score` (the loop's own score, such as Improve's), and
`risk` (a recorded review risk level).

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

The queue lives in memory. On restart it is rebuilt from GitHub and the run log by one sweep;
losing it loses no work and causes no wrong write, because every item is re-read before it acts.

## Priority

Finish what is closest to done, then what others wait on, then new work.

| Tier                   | Items                                                                      | Score within the tier          |
| ---------------------- | -------------------------------------------------------------------------- | ------------------------------ |
| 1 Merge-ready          | `merge` of a verified head on the current base                             | none (age)                     |
| 2 Unblocking           | `update-base` for the train head, `regenerate`, anything with `blocks > 0` | `blocks`                       |
| 3 People waiting       | Answered decisions to apply, `/tolva` commands, verify of a person's head  | none (age)                     |
| 4 Decisions defaulting | A decision whose `deadline` falls within `defaultingWindowHours`           | time left                      |
| 5 Revise               | Failing heads within the revise round limit                                | origin: external before own    |
| 6 Verify and review    | New heads, then reviews of heads that passed the gate                      | `risk`, then diff size (small) |
| 7 Improve              | One candidate per repository, from Improve's `choose`                      | Improve's existing score       |
| 8 Ledger               | Issue create, update, close; `record`, `learn`, and `promote`              | none (age)                     |

An item sits in the best-placed tier its kind or facts qualify it for: `blocks > 0` qualifies for
tier 2, `waiting: person` for tier 3, a `deadline` within the window for tier 4. `escalate` belongs
to tier 2, since it hands a stuck change to a person; `triage`, `build-round`, and `build-implement` to tier 7; a
`decision` that is neither answered nor defaulting soon to tier 8.

Policy may move tiers up for its own repository: listed tiers come first, the rest keep the order
above (keys are the names in kebab case, `verify-review` for tier 6). The owner config sets limits
and how repositories share a tier (round robin, so one busy repository cannot starve the others).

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
  budget: { calls: 200, costUsd: 20 } # machine-wide per UTC day, over every repository
```

## Concurrency and admission

One item per subject runs at a time: compare-and-set keeps parallel passes correct, but two passes on
one pull request only waste work. Beyond that, each resource has a limit.

| Resource                   | Default limit                          | Scope                         | Set in                                  |
| -------------------------- | -------------------------------------- | ----------------------------- | --------------------------------------- |
| Merge train                | 1                                      | Repository                    | Fixed ([Land](../stages/land.md))       |
| Agent calls                | 2                                      | Machine                       | Owner `scheduler.agents`                |
| Agent calls per CLI        | 1                                      | `claude`, `codex`, ...        | Owner `agents.limits`                   |
| Worktrees (verify, revise) | `--jobs`                               | Machine                       | Daemon flag                             |
| Forge-only items           | unlimited                              | Shared GitHub API rate budget | Writer                                  |
| Open Improve pull requests | `improve.wip`                          | Repository                    | Repository policy                       |
| Open Build implementations | `build.wip` (default 1)                | Repository                    | Repository policy                       |
| Write rates                | [writes](writes.md#rate-limits)        | Repository and kind           | Owner config; policy may lower          |
| Model cost and time        | [budget](llm.md#budgets) per call, day | Call, repository and kind     | Owner `agents.budget`; policy may lower |
| Model calls and cost       | unlimited                              | Machine, per day              | Owner `scheduler.budget`                |

Admission checks, in order: the hold (write kinds of a held repository are not admitted), the subject
lock, the resource limits, the budgets, and the write rate counters. Budgets (machine, repository,
kind) compare what remains today, summed from `agent/report` usage in the run log, with the item's
`cost` estimate: an item is held back once the day's budget is spent, or when its estimate does not
fit in what is left; without an estimate only the first applies. The per-call budget
([`agents.budget`](llm.md#budgets)) still ends a running call as `failed`. Verify and review run in
parallel up to the worktree and agent limits.

An item that is not admitted is `limited` with the limit that stopped it, the same outcome the
[writer](writes.md#recording) uses: deferred, not an error, retried on the next pass. It is recorded
when its reason changes, not every pass, as a `work/limited` event and a `limited` log line. `revise.attempts` and the Improve cooldown are not limits:
the loops stop proposing when they are reached.

## Triggers

A trigger only says "look at this subject"; what to do comes from reading it.

| Event                          | Seen by                                                 | Subjects queued                                                     |
| ------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------- |
| New or updated pull request    | Pull list polled by `updated_at`, with ETags            | That pull request (`new-head` or `pull-updated`)                    |
| Check suite or status finished | Statuses and check suites of each open head, with ETags | That pull request (`check-completed`)                               |
| Comment with `/tolva`          | Comments since the last poll                            | Its pull request, or the decisions for an issue (`command`)         |
| Merge to the default branch    | Default branch head, with an ETag                       | `record`, `promote`, and the pull requests last queued in the train |
| Periodic sweep                 | `--interval`                                            | Every open subject of every loop                                    |

The daemon polls between sweeps (`--poll`, default 60 seconds) through the forge's optional
[`changes`](../interfaces/providers.md) capability; a 304 costs no rate limit, so an idle repository
costs a handful of free requests per poll. A pass started by triggers sweeps only the repositories
they name and runs only the items whose subjects they name, each with the trigger as its `source`.
The first poll takes a baseline, and the poll before each sweep only moves the cursors. The sweep
recovers anything an event missed, so events only make passes sooner. Webhooks, when a public
endpoint exists, feed the same queue.

## Land serialization

Each repository has one merge train: its land-eligible pull requests (verified, allowed by a land
rule) in priority order. Only the head of the line gets `update-base`; the others wait as `queued`.
When the head merges, the next one is updated, verified again, and merged. Updating every behind
pull request at once starts a CI run for each, and all but one are behind again after the first
merge. A head that leaves eligibility (fails, needs a decision, conflicts) leaves the train and the
next one moves up; it rejoins at its age when it is eligible again.

## Bounded judgment

Some orders are judgment, not arithmetic: which of several equally pressing rules matters most for
this product's purpose. A read-only agent-contract kind `rank` may reorder a list code built:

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
  the kind of work `rank` in `agents.budget` (`kinds.rank` per call, `daily.kinds.rank` per day).

| Use       | Candidates                                            | Facts given                                  |
| --------- | ----------------------------------------------------- | -------------------------------------------- |
| `improve` | Top Improve candidates with tied pressure             | Purpose qualities, indicator, signal summary |
| `triage`  | Untriaged issues and ideas waiting for a first look   | Purpose, titles, bodies, labels              |
| `methods` | Optional model methods beyond what selection requires | The review's `risk`, change facts            |

For `methods`, [selection](../stages/verify/selection.md) still decides what is required; `rank`
only orders the optional methods, and those past `verify.budget.agentMinutes` are reported skipped.

`improve` and `triage` are wired today: `stage:improve` sends the eligible candidates tied on
pressure (status and weight) at the top, up to `max`, and `repo:triage` the untriaged ideas, oldest
first, up to `max`, by title, labels, and the start of the body; it then triages the first
`triage.perRun` (default five) of that order. TODO: `methods` waits for optional
model methods in selection; its switch parses but does nothing yet.

## Today

- Work items, the tier table, and the pure `order` live in core (`flow/work-items.ts`,
  `flow/tiers.ts`, `flow/order.ts`); `scheduler.tiers`, `scheduler.defaultingWindowHours`, and
  `scheduler.rank` are read from the repository config, `scheduler.budget` from the owner config.
- The daemon's loops propose `record`, `learn`, `improve`, `decision` (`repo:decisions`, the
  `decisions` loop), and `triage` (`repo:triage`, the `triage` loop) once per repository, and `review`, `revise`, and `merge` (Land's item;
  `stage:land` then decides between update, merge, and escalate) per open pull request, with `since`
  from when the pull request was opened. The other facts come from the run log and the sweep
  (`commands/operate/daemon/facts.ts`): `risk` from the newest review report of the pull request;
  `blocks`, the open pull requests whose latest `stage:land` result was `queued` behind it (its
  `ahead`); `waiting: person` while a `/tolva` command the watch saw on the subject is newer than the
  item's command's last run there; a decision's `deadline`, the earliest default deadline (topic
  `afterDays` after the mark's `since`) of the open decision issues, whose mark now records its
  `topic`; revise's score, 1 for others' pull requests and 0 for tolva's own (`tolva/` branches);
  Improve's, the `score` its latest run reported for the candidate it chose. With the `triage` loop,
  the sweep counts the open ideas: `triage` is proposed while one is untriaged, and also, to apply
  the owners' answers on triaged ideas, while a `/tolva` command on an issue is newer than the last
  `repo:triage` run there (`waiting: person`, tier 3); otherwise it waits in tier 7. A `/tolva`
  comment on an issue triggers both `decision` and `triage`. With the `build` loop, the sweep counts
  the ideas in discussion due a round (never discussed, or someone with write access commented after
  tolva's latest comment) and proposes one `build-round` item (`stage:build`) per repository while
  any is, with `waiting: person` (tier 3), since a round always answers an owner; any comment on an
  issue triggers it. The same loop counts the open `tolva:planned` issues ready to implement (every
  issue they depend on closed, no pull request from their branch yet) while fewer than `build.wip`
  (default 1) Build implementation pull requests are open, and proposes one `build-implement` item
  (`stage:build --implement`, tier 7) while any is; a merge to the default branch triggers it. Applying answers calls no model, but the
  item is admitted as agent work, so a spent `triage` budget delays the answers too. `cost` is the median of
  the same kind's recent runs in the repository (`limits/cost.ts`): minutes from `command/run`,
  calls and cost from `agent/report` summed per run. Diff size is not a fact yet.
- The daemon runs the ordered items with one item per subject at a time and the resource limits
  above: Land serial per repository, agent calls 2 per machine and 1 per runner (the runners
  `pickAgents` would use; every agent item uses the first, so agent items run one at a time in
  practice), `--jobs` worktrees for revise, improve, learn, and `build-implement`, and forge-only items (`record`,
  `decision`) unlimited. Items of one subject also keep the loop order (review, revise, land; record,
  learn, improve), because Land reads the review status a review in the same pass writes.
- Triggers: the periodic sweep, and between sweeps the polled forge `changes` (GitHub: ETags) as in
  [triggers](#triggers). `/tolva` comments are kept in memory for a week for `waiting`; a restart
  forgets them, which only delays the subject to its tier.
- Land has a train: a behind pull request gets `update-base` only at the head of the line and
  reports `queued` (with `ahead`) otherwise. The train is read by `stage:land` itself, only for a
  behind pull request, from the other open pull requests a land rule allows that are verified or
  being verified again; its order is `order` over `merge` and `update-base` items. A member being
  verified again on the current base (CI or `tolva/verify` pending while it is not behind, including
  when the forge reports it blocked on its running required checks or has not computed it yet) is in
  flight and counts as a `merge`, so an older pull request that becomes eligible meanwhile is
  queued behind it instead of being updated as well.
- Improve's `choose` (`commands/stage/improve/select.ts`) is its score: status, weight, severity,
  deterministic fixer, signal count; one candidate per pass, under WIP, cooldown, and module
  budgets. With `scheduler.rank.improve`, the candidates tied on pressure at the top are reordered by
  a recorded `rank` result (`runtime/rank/`), asked for when none is recorded for that input.
- `selectReview` takes only the changed files: `failedBefore` was removed, because review runs only
  on heads whose `tolva/verify` passed, and the unread `origin` with it.
- Admission (`commands/operate/daemon/admission.ts`) checks, when the order reaches an item, the
  hold (read once per repository per pass) for the kinds that change code, branches, or history
  (`revise`, `update-base`, `regenerate`, `merge`, `improve`, `learn`, `build-round`,
  `build-implement`, `promote`), the
  machine-wide daily budget, the repository and kind daily budgets for items that call a model (by
  the item's kind, which is the `stage` its reports name) against the item's `cost`, and the write
  rate a `decision` item's issue would exceed, with the repository's `agents.budget` and
  `writes.limits` read from its clone.

- After every pass the daemon runs its notify step over the run log
  ([notifications](../interfaces/decisions.md#notifications)); it is not a work item and takes no
  admission.

Migration order: work items and the pure order in core (done); the merge train (done); subject
locks and resource limits, so one repository runs in parallel (done); admission with the hold, the
writer's rate limits, #111 budgets, and `cost` (done); event triggers (done); `rank` behind its
policy switches (done for `improve`).

## Open questions

- Whether to hand the train to GitHub's merge queue where a repository has it enabled.
