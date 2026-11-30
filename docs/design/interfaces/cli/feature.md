# `feature` commands

Commands about [features](../../model/features.md) and their claims.

## `feature:list`

Scope `read`. Features by status. `--status goal|invariant|proposed|retired` filters.

`result`: for each feature, id, title, status, and claims passing out of total from the latest
evidence on the default branch.

## `feature:show <id>`

Scope `read`. One feature with each claim, the evidence linked to it, and the latest result of that
evidence.

## `feature:cases`

Scope `forge`. Drafts `.tolva/features/<id>.cases.yml` for every `goal` and `invariant` feature on
the default branch that has claims and no cases file, and opens the result as a pull request from
`tolva/claim-cases`. One `draft-claim-cases` [agent task](../agent-contract.md) reads a worktree
of the default branch; code keeps a case only when it names a claim of its feature exactly and its
command is one plain shell line off the network ([drafted cases](../../stages/verify/runtime.md#drafted-cases)).
Merging the pull request is the owner's approval: verify runs cases from the base branch only. The
call counts against Build's daily budget and is recorded as `agent/task` and `agent/report` events.

```
tolva feature:cases [--dry-run]
```

Nothing is drafted while the pull request is open. A runner failure, a blocked or declined call, or
a draft with no usable case proposes nothing and says why.

`result`: the default branch, per feature the cases file, the cases kept, and why each dropped one
was dropped; the agent, its error or stop reason, and the pull request. `effects`: commit, push,
pull request; with `--dry-run` they are planned and nothing is written.

## `feature:propose <id>`

Scope `forge`. Opens a pull request that adds or changes a feature file with status `proposed`.
Merging it is the owner's approval; tolva then moves it to `goal`. A person can use it directly for
a small, already clear feature. Not built yet.

At the end of a discussion, [`stage:build`](stage.md#stagebuild-idea-alias-build) opens the same
kind of pull request for the approved spec, but writes its features as `goal` directly: the spec
was approved already, and merging the pull request is the owner's approval of the feature files.

`effects`: branch, commit, pull request.

## `feature:retire <id>`

Scope `forge`. Opens a pull request that marks a feature `retired` and lists the evidence that
will be deleted with it once merged.

`effects`: branch, commit, pull request.
