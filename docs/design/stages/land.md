# Land

Land merges heads that Verify passed. It judges nothing: it keeps verified changes mergeable and
merges them one at a time. It is a [reconcile](../structure/reconcile.md) loop: each pass reads the
change's state, decides at most one step with a pure function, applies it only if the head has not
moved, records it, and stops.

## Trigger

`stage:land` on one pull request, proposed by the daemon's `land` loop for every open pull request
head. A verified pull request waits `queued` in its repository's merge train; only the head of the
line is updated and merged ([scheduler](../structure/scheduler.md#land-serialization)).

```
verified ─► queued ─► updating ─► merging ─► merged
   ▲                     │
   │                     ▼ new head
   └───────────────── Verify
                         │
                         └────► needs-human
```

## Work it runs

None. Land runs no work type, no recipe, and no agent task, edit or judgment. Every step is
deterministic:

| Step              | Notes                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Assess            | Land rule, required verdicts present on the head, mergeability, base freshness                                           |
| Update            | Bring the base in, which makes a new head for Verify                                                                     |
| Resolve conflicts | Conflicts go to Revise, which asks an update bot to rebase, or to a person                                               |
| Merge             | Merge commit, never squash; only the verified head; one merge per repository at a time                                   |
| Escalate          | Label, what was tried, and the decision the owner must make                                                              |
| Close             | tolva's own change `tolva/verify` rejected, or one its `owned` policy settles: a comment saying why, then close unmerged |

## Gates

- **Land rules.** A `land` rule (matching origin, update type, author, label, or area) must allow
  `merge`; `comment` only reports that the change is ready, and no matching rule leaves it to a
  person. A pull request from a fork has origin `human` even when its branch is named like tolva's
  (`tolva/improve/…`), so a rule for `improve` or `build` never merges it
  ([change](../overview/concepts.md#change)).
- **Verdicts on the exact head.** `tolva/verify` passed on the current head, and `tolva/review` has
  not failed and needs no decision. Land reads verdicts, it does not make them: `needs-decision`
  waits for the owner's answer on that head (for tolva's own change, only as long as its
  [`owned` policy](#owned-decisions) allows), `fail` goes back to its producer, and `reject` on
  tolva's own change closes it (below) ([verdicts](../interfaces/verdicts.md)).
- **Mergeability.** A clean merge on the current base; a base that moved is brought in first, and
  the new head is verified again.
- **Merge train.** Merges are serial per repository: back-to-back merges corrupt lockfiles, so the
  next change is updated onto the new base and verified again.

## Rejected changes

When `tolva/verify` [rejects](../interfaces/verdicts.md#reject) the head of tolva's own change
(origin `improve`, `build`, or `learn`), as with a signal-fix that left its indicator unchanged, Land closes
it whatever the land rules say, since no rule would ever merge it:

1. **Revise first, once, when it may help.** When another check failed on the head as well (the
   change did not build, or its tests failed), Revise may push to the branch, has not revised the
   pull request yet, and is not blocked on this head, Land waits (`pending`) for Revise's one try.
   A change that built and simply had no effect gets no try.
2. **Close.** Otherwise Land removes its progress label, leaves a comment naming the head and the
   reason from the status title (each indicator before and after, such as
   `` `coverage/lines` before 99.2 %, after 99.2 % ``), and closes the pull request unmerged
   (`rejected`).
3. **Record.** For an Improve pull request, Land records an `improve/declined` event with outcome
   `rejected`, the pull request, its marker's rule and fingerprints, and the reason. Improve cools
   those signals down for `improve.cooldownDays`
   ([declined candidates](improve/README.md#declined-candidates)), and `stage:learn` adds the reason
   to its lesson for the closed improvement.

A person's pull request is never closed, whatever its status says: for it the same finding is a
decision. A person can still answer `/tolva accept` on the head before Land's next pass closes it.

## Owned decisions

tolva's own change (origin `improve`, `build`, or `learn`) that waits on `needs a decision` is not left to a
person: the owner did not write it, and an open question on it only holds a WIP slot and its
signals. Land settles it by the base branch's `owned` policy, whatever the land rules say, in this
order:

1. **Verify again on the current base** (`owned.reverify`, default on). When the head lacks commits
   of its base (read in the clone, as [Revise](revise.md#bringing-the-base-in-first) does, or the
   forge reports it behind), the decision was asked under an older policy and older verify code:
   Verify runs from the base branch's workflow, policy, and, in tolva's own repository, its code,
   so a base that moved is exactly what makes a verdict stale. Land brings the base in
   (`updating`), and the new head is verified again, so later policies such as
   [reject](../interfaces/verdicts.md#reject) apply to it. A conflicting head is Revise's.
2. **Split a change over the diff budget** (`owned.split`, default on, Improve only). When
   `tolva/verify` names `transition/over-budget` among the findings it asks about, Land closes the
   change with outcome `oversized`, and Improve proposes the same fix again with half the signals,
   without the cool-down ([oversized](improve/README.md#oversized-and-undecided-pull-requests)).
3. **Close on the recorded judge's no** (`owned.judge`, default off). When Verify recorded a
   [`judge-tradeoff`](verify/tradeoff.md#intent-check) answer for the head that says the intent does
   not justify the trade-off, Land closes the change (`unjustified`) with the judge's reason. The
   judge never accepts a change: a model's claim is at most `decide`, and only a person's
   `/tolva accept` can turn a decision into a merge. It is off by default because the answer exists
   only where Verify ran the judge (outside CI, with `verify.tradeoff.judge` or a recipe agent, at a
   model call per neutral head), and a model's no would then throw away work without a person.
   Reading the recorded answer costs nothing more.
4. **Close a decision left open** (`owned.decideAfter`, hours, default 24, `null` waits for a
   person). When the decision was asked longer ago than that (the time the forge reports for the
   verdict's status), Land closes the change with outcome `undecided`.

Each close leaves a comment naming the head and the reason, removes the progress label, and, for
an Improve change, records the `improve/declined` event with that outcome and the pull request:
Improve cools its signals down (except an oversized split) and `stage:learn` says why in its
lesson. `tolva/verify` names the findings it asks about in its status title
(`tolva: needs a decision: transition/over-budget: 491 changed lines exceed the budget of 300`), so
Land reads them without the report. A person can still answer `/tolva accept` before Land's next
pass. A person's or a dependency update's pull request waits for a person as before.

```yaml
owned:
  decideAfter: 48 # hours; null waits for a person
  split: true
  reverify: true
  judge: false
```

## Output

A merge, a base update that sends the new head back to Verify, an escalation, or the close of a
rejected change or of tolva's own change its `owned` policy settled (`settled`).

### Labels

Each state a pull request stays in between passes is visible as one progress label, set and
removed by the [reconcile](../structure/reconcile.md#progress-labels) pass through the writer:

| State      | Label            | Color    | Set                                               |
| ---------- | ---------------- | -------- | ------------------------------------------------- |
| `queued`   | `tolva:queued`   | `c5def5` | Waiting in the merge train behind another         |
| `updating` | `tolva:updating` | `fbca04` | With the base update, kept while it is reverified |
| `merging`  | `tolva:merging`  | `0e8a16` | With the merge; removed once it merged            |

A pull request carries at most one of them. Escalation swaps it for `tolva:needs-human`; a merged,
closed, or rejected pull request, a failed verification, or a land rule that no longer allows the change
clears it. While the forge is still computing mergeability, or the head is being verified again,
the label stays as it is. Labels tolva writes are created with their color and description when the
repository does not have them yet.

## Boundaries

- **Only verified heads merge.** If the head differs from the one Verify passed, Land sends it back.
- **Land never writes code.** Its only commit is the base update; conflicts are Revise's or a
  person's.
- **History is never rewritten.** Where force pushes are blocked, a replacement branch and pull
  request supersede the old one.
- **Policy decides the action.** At L0 Land only reports that a change is ready; at L2 it merges.
