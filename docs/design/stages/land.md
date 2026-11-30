# Land

Land merges heads that Verify passed. It judges nothing: it keeps verified changes mergeable and
merges them one at a time. It is a [reconcile](../structure/reconcile.md) loop: each pass reads the
change's state, decides at most one step with a pure function, applies it only if the head has not
moved, records it, and stops.

## States

```
verified ─► queued ─► updating ─► merging ─► merged
   ▲                     │
   │                     ▼ new head
   └───────────────── Verify
                         │
                         └────► needs-human
```

A verified pull request waits `queued` in its repository's merge train; only the head of the line is
updated and merged ([scheduler](../structure/scheduler.md#land-serialization)).

## Labels

Each state a pull request stays in between passes is visible as one progress label, set and removed
by the [reconcile](../structure/reconcile.md#progress-labels) pass through the writer:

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

## Steps

| Step              | Kind                | Notes                                                                                  |
| ----------------- | ------------------- | -------------------------------------------------------------------------------------- |
| Assess            | Deterministic       | Policy entry, required verdicts present on the head, mergeability, base freshness      |
| Update            | Deterministic       | Bring the base in; regenerate lockfiles and generated files instead of merging them    |
| Resolve conflicts | Script, then routed | Generated files are regenerated; source conflicts go to the producer or Revise         |
| Merge             | Deterministic       | Merge commit, never squash; only the verified head; one merge per repository at a time |
| Escalate          | Deterministic       | Label, what was tried, and the decision the owner must make                            |

## Invariants

- **Only verified heads merge.** If the head differs from the one Verify passed, Land sends it back.
- **Land reads verdicts, it does not make them.** A `pass` merges, `needs-decision` waits for the
  owner's answer on that head, and `fail` goes back to its producer ([verdicts](../interfaces/verdicts.md)).
- **Merges are serial per repository.** Back-to-back merges corrupt lockfiles; the next change is
  updated onto the new base and verified again.
- **History is never rewritten.** Where force pushes are blocked, a replacement branch and pull
  request supersede the old one.
- **Policy decides the action.** At L0 Land only reports that a change is ready; at L2 it merges.
