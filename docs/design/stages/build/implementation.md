# Implementation

The last step of [Build](README.md): `stage:build --implement` implements planned issues, one
agent per planned issue, as bounded edits ([LLM boundaries](../../structure/llm.md)).

## Choosing an issue

An open planned issue whose dependencies' issues are closed and whose branch
`tolva/build/<idea>-<key>` has no pull request yet is due, unless its idea has an open
`tolva:replan` issue ([replanning](planning.md#replanning)). At most `build.wip` (default 1)
implementation pull requests are open at once.

## Classification

The issue is first [classified](../../work/classification.md): a person's `/tolva type <work-type>`
answer on it, then the work types' rules over its labels and the files it names, then the type its
plan gave it, then one bounded `classify-work` call when only its text can tell, then
`feature-slice`.

## Recipe

Its work type's recipe then runs in a worktree of the default branch:

- `implement` is one `implement-plan` edit with the issue, its claims, the approved spec, the goal
  features, and the files it names;
- `bugfix` first has a `reproduce-bug` edit write a failing test, then fixes, then proves the test
  red on the base and green on the head;
- `refactor` requires the unchanged tests to pass on both sides.

Each task gets the work type's guidance as its work-type prompt layer, and the work type's
[configuration](../../work/configuration.md) picks agents, [attempts](../../work/attempts.md), and
budget. Done is proven by its acceptance claims, not by the agent: the checks run the repository
tests and refuse a change that weakens tests, and the claims' cases are left to Verify on the pull
request.

## Outcome

A passing change within the item's diff budget becomes a pull request through the writer that closes
the planned issue, refers to the idea, says the work type and how to change it, and, when the recipe
proved more than one passing edit, carries its [evidence](../../work/evidence.md). One over its
budget sends the idea back to planning instead ([replanning](planning.md#replanning)); a blocked
agent comments on the issue; a declined one is recorded.
