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

| Kind                            | Proposed by          | Uses                     |
| ------------------------------- | -------------------- | ------------------------ |
| `verify`                        | Verify loop          | Worktree, CI             |
| `review`                        | Review loop          | Agent call               |
| `revise`                        | Revise loop          | Worktree, agent call     |
| `update-base`, `regenerate`     | Land loop            | Merge train              |
| `merge`, `escalate`             | Land loop            | Merge train, forge write |
| `decision`                      | Decision resolution  | Forge write              |
| `improve`, `learn`              | Improve, Learn       | Worktree, agent call     |
| `ledger`, `record`              | Issue ledger, record | Forge write              |
| `triage`, `build-round` (later) | [Issues](issues.md)  | Agent call               |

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
| 8 Ledger               | Issue create, update, close; `record` and `learn`                          | none (age)                     |

An item sits in the best-placed tier its kind or facts qualify it for: `blocks > 0` qualifies for
tier 2, `waiting: person` for tier 3, a `deadline` within the window for tier 4. `escalate` belongs
to tier 2, since it hands a stuck change to a person; `triage` and `build-round` to tier 7; a
`decision` that is neither answered nor defaulting soon to tier 8.

Policy may move tiers up for its own repository: listed tiers come first, the rest keep the order
above (keys are the names in kebab case, `verify-review` for tier 6). The owner config sets limits
and how repositories share a tier (round robin, so one busy repository cannot starve the others).

```yaml
# .tolva/config.yml on the default branch
scheduler:
  tiers: [people-waiting, merge-ready] # a team that answers fast and wants it acted on first
  defaultingWindowHours: 24
  rank: { improve: false, triage: false, methods: false } # bounded judgment, off by default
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
| Write rates                | [writes](writes.md#rate-limits)        | Repository and kind           | Owner config; policy may lower          |
| Model cost and time        | [budget](llm.md#budgets) per call, day | Call, repository and kind     | Owner `agents.budget`; policy may lower |

Admission checks, in order: the hold (write kinds of a held repository are not admitted), the subject
lock, the resource limits, the budgets, and the write rate counters. Budgets compare what remains
today, summed from `agent/report` usage in the run log, with the item's `cost` estimate (today: with
nothing, so an item is held back once the day's budget is spent); the per-call budget
([`agents.budget`](llm.md#budgets)) still ends a running call as `failed`. Verify and review run in
parallel up to the worktree and agent limits.

An item that is not admitted is `limited` with the limit that stopped it, the same outcome the
[writer](writes.md#recording) uses: deferred, not an error, retried on the next pass. It is recorded
when its reason changes, not every pass, as a `work/limited` event and a `limited` log line. `revise.attempts` and the Improve cooldown are not limits:
the loops stop proposing when they are reached.

## Triggers

A trigger only says "look at this subject"; what to do comes from reading it.

| Event                          | Seen by                                      | Subjects queued                  |
| ------------------------------ | -------------------------------------------- | -------------------------------- |
| New or updated pull request    | Pull list polled by `updated_at`, with ETags | That pull request                |
| Check suite or status finished | Checks on the heads tolva is waiting for     | That pull request                |
| Comment with `/tolva`          | Comments since the last pass                 | The decision's subject           |
| Merge to the default branch    | Base SHA change                              | The train's next head, `record`  |
| Periodic sweep                 | `--interval`                                 | Every open subject of every loop |

The sweep recovers anything an event missed, so events only make passes sooner. Webhooks, when a
public endpoint exists, feed the same queue.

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
- **Effect.** The result is recorded against the digest of its input and read by the next pass as a
  fact, like a verdict; the order function stays pure. It never adds or drops an item, crosses a
  tier, changes admission, or touches a verdict, finding, or decision.
- **Policy.** Each use is off until `scheduler.rank.<use>` enables it, and runs under its own budget.

| Use       | Candidates                                            | Facts given                                  |
| --------- | ----------------------------------------------------- | -------------------------------------------- |
| `improve` | Top Improve candidates with tied pressure             | Purpose qualities, indicator, signal summary |
| `triage`  | Untriaged issues and ideas waiting for a first look   | Purpose, titles, bodies, labels              |
| `methods` | Optional model methods beyond what selection requires | The review's `risk`, change facts            |

For `methods`, [selection](../stages/verify/selection.md) still decides what is required; `rank`
only orders the optional methods, and those past `verify.budget.agentMinutes` are reported skipped.

## Today

- Work items, the tier table, and the pure `order` live in core (`flow/work-items.ts`,
  `flow/tiers.ts`, `flow/order.ts`); `scheduler.tiers` and `scheduler.defaultingWindowHours` are read
  from the repository config. `cost` is not a field yet: nothing estimates it before admission.
- The daemon's loops propose from the sweep alone: `record`, `learn`, and `improve` once per
  repository, and `review`, `revise`, and `merge` (Land's item; `stage:land` then decides between
  update, merge, and escalate) per open pull request, with `since` from when the pull request was
  opened. No other facts are filled in yet, so review's `risk`, `blocks`, and `waiting` play no part.
- The daemon runs the ordered items with one item per subject at a time and the resource limits
  above: Land serial per repository, agent calls 2 per machine and 1 per runner (the runners
  `pickAgents` would use; every agent item uses the first, so agent items run one at a time in
  practice), `--jobs` worktrees for revise, improve, and learn, and forge-only items (`record`)
  unlimited. Items of one subject also keep the loop order (review, revise, land; record, learn,
  improve), because Land reads the review status a review in the same pass writes. Only the periodic
  sweep triggers passes.
- Land has a train: a behind pull request gets `update-base` only at the head of the line and
  reports `queued` otherwise. The train is read by `stage:land` itself, only for a behind pull
  request, from the other open pull requests a land rule allows that are verified or being verified
  again (CI or `tolva/verify` pending); its order is `order` over `merge` and `update-base` items.
- Improve's `choose` (`commands/improve/select.ts`) is the only score: status, weight, severity,
  deterministic fixer, signal count; one candidate per pass, under WIP, cooldown, and module budgets.
- `selectReview` takes only the changed files: `failedBefore` was removed, because review runs only
  on heads whose `tolva/verify` passed, and the unread `origin` with it.
- Admission (`commands/operate/daemon/admission.ts`) checks, when the order reaches an item, the
  daily budgets for items that call a model (by the item's kind, which is the `stage` its reports
  name) and the write rate a `decision` item's issue would exceed, from the run log, with the
  repository's `agents.budget` and `writes.limits` read from its clone. No hold check yet, and no
  `cost` estimate.

Migration order: work items and the pure order in core (done); the merge train (done); subject
locks and resource limits, so one repository runs in parallel (done); admission with the writer's
rate limits and #111 budgets (done, without the hold and `cost`); event triggers; `rank` behind its
policy switches last.

## Open questions

- Whether to hand the train to GitHub's merge queue where a repository has it enabled.
