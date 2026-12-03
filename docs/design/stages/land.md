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

## Gates

- **Land rules.** A `land` rule (matching origin, update type, author, label, or area) must allow
  `merge`; `comment` only reports that the change is ready, and no matching rule leaves it to a
  person. A pull request from a fork has origin `human` even when its branch is named like tolva's
  (`tolva/improve/…`), so a rule for `improve` or `build` never merges it
  ([change](../overview/concepts.md#change)).
- **Verdicts on the exact head.** `tolva/verify` passed on the current head, and `tolva/review` has
  not failed and needs no decision. Land reads verdicts, it does not make them: `needs-decision`
  waits for the owner's answer on that head, and `fail` goes back to its producer
  ([verdicts](../interfaces/verdicts.md)).
- **Mergeability.** A clean merge on the current base; a base that moved is brought in first, and
  the new head is verified again.
- **Merge train.** Merges are serial per repository: back-to-back merges corrupt lockfiles, so the
  next change is updated onto the new base and verified again.

## Output

A merge, a base update that sends the new head back to Verify, or an escalation.

### Labels

Each state a pull request stays in between passes is visible as one progress label, set and
removed by the [reconcile](../structure/reconcile.md#progress-labels) pass through the writer:

| State      | Label            | Color    | Set                                               |
| ---------- | ---------------- | -------- | ------------------------------------------------- |
| `queued`   | `tolva:queued`   | `c5def5` | Waiting in the merge train behind another         |
| `updating` | `tolva:updating` | `fbca04` | With the base update, kept while it is reverified |
| `merging`  | `tolva:merging`  | `0e8a16` | With the merge; removed once it merged            |

A pull request carries at most one of them. Escalation swaps it for `tolva:needs-human`; a merged
or closed pull request, a failed verification, or a land rule that no longer allows the change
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
