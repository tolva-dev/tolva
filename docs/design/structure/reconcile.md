# Reconcile

Every long-running flow (Verify scheduling, Land, Revise, Build discussions, the issue ledger) is a
reconcile loop. Each pass reads the world, decides at most one action with a pure function, applies
it if the world has not moved, records it, and stops. Restarting tolva, running two passes at once,
or losing the local database never produces a wrong write.

## Shape

```
read ──► snapshot ──► decide(snapshot, policy, now) ──► action | none ──► apply(action, expected)
 (forge, run log,       (pure, in core)                                   (re-read, compare, write)
  verdicts)
```

| Part   | Kind          | Rules                                                                            |
| ------ | ------------- | -------------------------------------------------------------------------------- |
| Read   | Deterministic | One snapshot per subject: pull request, issue, or discussion                     |
| Decide | Pure function | No I/O, no clock (`now` is an argument), no model calls; same input, same output |
| Apply  | Deterministic | Re-read the fields the action depends on; write only if they are unchanged       |
| Record | Deterministic | The snapshot digest, the action, and the outcome go to the run log               |

## Snapshot

A snapshot holds only facts: head and base SHAs, mergeability, check runs and statuses on the head,
verdicts recorded for the head, labels, the summary comment, linked issues, open hold issues, and the
policy read from the default branch. Model output enters only as verdicts and findings already
recorded against an exact SHA; `decide` never asks a model anything.

Policy is read from the default branch, never from the change being decided, so a pull request
cannot lower the bar it is judged by. Policy is all of `.tolva/config.yml`: thresholds and rules,
and also the repository plugins it loads and the module opt-ins that run repository code, such as
`modules.unused.runRepositoryConfigs`. A change cannot opt itself into running its own code; the
pull request commands read the config of the base branch, the repository commands (`improve`,
`learn`, `decide`, `decisions`, `ledger`, `init`) that of the default branch, and the daemon runs
every item in a clone reset to the default branch ([Trust](../interfaces/modules.md#trust)).

## Actions

| Action             | Expected state checked before applying                  |
| ------------------ | ------------------------------------------------------- |
| `verify`           | Head SHA has no verdict yet                             |
| `review`           | Head SHA has passed the gate and has no review yet      |
| `update-base`      | Head and base SHAs                                      |
| `regenerate`       | Head SHA; only generated files and lockfiles change     |
| `merge`            | Head SHA equals the verified SHA; required checks green |
| `revise`           | Head SHA and failing verdict; round limit not reached   |
| `label`, `comment` | Current labels or comment revision                      |
| `escalate`         | Not already escalated for this head                     |
| `ledger`           | Issue body revision (see [issues](issues.md))           |

When the expected state differs, the action is dropped and the subject is queued for another pass:
the world moved, so the decision is stale. Merges pass the expected head SHA to the forge as well,
so a push between the check and the merge fails the merge instead of landing an unverified head.
Apply turns an action into [writes](writes.md) that carry its expected state; the writer performs
the compare-and-set, the hold check, and the run log record.

## Triggers and pacing

Passes run on new heads, check and verdict events seen by polling, and a periodic sweep. A pass takes
one step, so a change moves `verified → queued → updating → merging` over several passes, each
visible as a label (below). Which passes run first and how many run at once is the [scheduler](scheduler.md)'s job: one
merge train per repository, limits per resource, budgets and rate limits as admission control. A
stale action is not retried in place; its subject goes back to the scheduler's queue and the next
pass reads it fresh.

## Progress labels

Where a subject is in a flow is shown as one progress label, which `decide` treats as part of the
action. Land's are `tolva:queued`, `tolva:updating`, and `tolva:merging`
([Land labels](../stages/land.md#labels)). Every action Land decides names the progress label the
pull request should carry (`payload.progress`, empty for none) and expects the labels it saw; apply
turns it into a `label` write that removes every other progress label and adds that one, ahead of the
step's own writes, so the label changes in the same pass as the step. A merge then clears the label
once it merged. A step with nothing to do (`queued`, `merged`, `closed`, waiting on a person)
becomes a `label` action when the labels do not show it yet, and no action when they do. Labels are
still written while held, but a held step's label is not, since the step itself is not taken.

## Hold

An open issue labeled `tolva:hold` in a repository turns every write action except `label`,
`comment`, `ledger`, and `review` (which only reports) into `none` with the reason `held`. It is the owner's stop switch and needs
no config change or restart. Until every flow runs as a reconcile loop, `stage:land`, `stage:revise`,
`stage:improve`, and `stage:learn` check the hold themselves; reports (`verify`, `review`) continue.

## Testing

`decide` is tested with tables of snapshots and expected actions, including stale and conflicting
states. Apply is tested against a fake forge that changes state between read and write.
