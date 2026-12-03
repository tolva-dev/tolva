# Implementation

The last step of [Build](README.md): `stage:build --implement` implements planned issues, one
agent per planned issue, as bounded edits ([LLM boundaries](../../structure/llm.md)).

## Choosing an issue

An open planned issue is ready when every issue its **Depends on** list names is closed and its
branch `tolva/build/<idea>-<key>` never had a pull request (one closed unmerged is not proposed
again), unless its idea has an open `tolva:replan` issue ([replanning](planning.md#replanning)).
With an idea named, only that idea's planned issues count.

While fewer than `build.wip` (default 1) pull requests from implementation branches are open, the
oldest ready issue is taken up, one per run. An issue tried before at the same issue text and
default branch head is skipped, so a blocked or declined try waits until the issue text changes,
and a spent `agents.budget` daily budget (work `build-implement`) defers it. A held repository
stops the run. The daemon's sweep reads the same run log at its clone's head: it proposes
`stage:build --implement` only while some ready issue was not tried there, so an issue skipped as
tried, or one whose branch already has a pull request, does not bring the item back every pass.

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
budget. After each `done` or `partial` reply of an edit, the checks require a change, refuse one
that weakens tests, and run `revise.test` when set; what is left goes back to the same session
while rounds remain. Done is proven by its acceptance claims, not by the agent: claim cases are not
run locally but left to Verify on the pull request.

## Outcome

A passing change within the item's diff budget is committed on the branch as the forge's identity,
and the writer opens a pull request (origin `build`) titled after the issue. Its body lists each
claim with the agent's evidence and its claim case if one exists, how it was checked, the agent's
notes (changes against the diff, follow-ups), the work type with why and how to change it, the
recipe's [evidence](../../work/evidence.md) when it proved more than one passing edit, and closes
the planned issue and refers to the idea. The agent's `comment` intents go on the pull request.

A change over its budget opens nothing: the issue is commented on and labeled `tolva:replan`, and
the idea goes back to planning ([replanning](planning.md#replanning)). A blocked agent's summary
and blockers are commented on the planned issue; a declined, failed, or rejected call is only
recorded in the run log on the issue.
