# `feature` commands

Commands about [features](../../model/features.md) and their claims.

## `feature:list`

Scope `read`. Features by status. `--status goal|invariant|proposed|retired` filters.

`result`: for each feature, id, title, status, and claims passing out of total from the latest
evidence on the default branch.

## `feature:show <id>`

Scope `read`. One feature with each claim, the evidence linked to it, and the latest result of that
evidence.

## `feature:propose <id>`

Scope `github`. Opens a pull request that adds or changes a feature file with status `proposed`.
Merging it is the owner's approval; tolva then moves it to `goal`. Build uses this at the end of a
discussion; a person can use it directly for a small, already clear feature.

`effects`: branch, commit, pull request.

## `feature:retire <id>`

Scope `github`. Opens a pull request that marks a feature `retired` and lists the evidence that
will be deleted with it once merged.

`effects`: branch, commit, pull request.
