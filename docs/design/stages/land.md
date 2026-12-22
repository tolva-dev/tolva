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

| Step              | Notes                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------- |
| Assess            | Land rule, required verdicts present on the head, mergeability, base freshness         |
| Update            | Bring the base in, which makes a new head for Verify                                   |
| Resolve conflicts | Conflicts go to Revise, which asks an update bot to rebase, or to a person             |
| Merge             | Merge commit, never squash; only the verified head; one merge per repository at a time |
| Escalate          | Label, what was tried, and the decision the owner must make                            |
| Close             | tolva's own change `tolva/verify` rejected: a comment saying why, then close unmerged  |

## Gates

- **Land rules.** A `land` rule (matching origin, update type, author, label, or area) must allow
  `merge`; `comment` only reports that the change is ready, and no matching rule leaves it to a
  person. A pull request from a fork has origin `human` even when its branch is named like tolva's
  (`tolva/improve/…`), so a rule for `improve` or `build` never merges it
  ([change](../overview/concepts.md#change)).
- **Verdicts on the exact head.** `tolva/verify` passed on the current head, and `tolva/review` has
  not failed and needs no decision. Land reads verdicts, it does not make them: `needs-decision`
  waits for the owner's answer on that head, `fail` goes back to its producer, and `reject` on
  tolva's own change closes it (below) ([verdicts](../interfaces/verdicts.md)).
- **Mergeability.** A clean merge on the current base; a base that moved is brought in first, and
  the new head is verified again.
- **Merge train.** Merges are serial per repository: back-to-back merges corrupt lockfiles, so the
  next change is updated onto the new base and verified again.

## Rejected changes

When `tolva/verify` [rejects](../interfaces/verdicts.md#reject) the head of tolva's own change
(origin `improve` or `build`), as with a signal-fix that left its indicator unchanged, Land closes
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

## Output

A merge, a base update that sends the new head back to Verify, an escalation, or the close of a
rejected change.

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
