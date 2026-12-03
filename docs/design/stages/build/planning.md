# Planning

The step of [Build](README.md) between an approved spec and its implementation: once the feature
pull request merged, the next `stage:build` run splits the spec into planned issues.

## Plan

Each open `tolva:features-goal` idea without `tolva:planned` is planned:

- **No plan in the running summary yet.** The approved spec is read back as for the feature files,
  and one `plan-spec` call (under the same budgets as the rounds) splits it into at most eight
  items, each one reviewable pull request with the acceptance claims it makes pass, the earlier
  items it depends on, its [work type](../../work/classification.md), and its diff budget. The
  call gets the spec, the goal features with their claims on the default branch, the files the
  discussion names, the registered work types, and the earlier items of a plan made before (merged,
  or over budget). Code checks the plan against the spec ([decomposition](#decomposition)); a plan
  that does not hold is skipped. Otherwise it is written into the running summary, its digest in
  the discussion marker, before any issue is opened.
- **A plan recorded.** It is read back with no model call, only when it still digests to the
  marker; an edited plan is skipped.

Then each item, in plan order, gets its `tolva:planned` issue through the writer, fingerprinted
`plan/<idea>/<key>`, with the claims to make pass, the issues it depends on, its work type and
budget, and a reference to the idea. An open issue is refreshed, a closed one is left alone, and a
create past the writer's issue limit waits for a later run, so a plan may take several runs to
open. The plan in the summary then links each issue; once every item has one, the idea is labeled
`tolva:planned`, a comment lists the issues, and an open issue of an earlier plan the new one
dropped is commented on and closed. Each planned issue is then [implemented](implementation.md).

## Decomposition

A Build spec is decomposed into child work by one `plan-spec` call, and each item carries its own
work type and a diff budget: the most lines of product code (test files do not count) its pull
request may add and remove together. Code holds the plan to the spec before anything is recorded:
keys are unique; dependencies name items of the plan that come before (so there is no cycle); every
claim is the spec's, and every claim of the spec belongs to some item or to an earlier item that
merged; the work type is registered; the budget is at most its work type's cap (`diffLines` of
its [configuration](../../work/configuration.md), else 500 lines); and no item reuses the key of an
earlier item. The item's work type and budget are written into the summary's plan and the planned
issue's body, where classification reads the type back (`plan`).

## Replanning

An implementation that passes its recipe but changed more product lines than the item's budget
(lowered by its work type's `diffLines`) is not proposed: the planned issue says so and is labeled
`tolva:replan`, and the idea loses its plan and `tolva:planned`, so the next run plans what is left
again. That `plan-spec` call sees the earlier items (merged ones, and the one over budget), must
split the over-budget item under new keys, and once its issues are open the open issues of the old
plan it no longer has, the over-budget one among them, are closed. While an idea has an open
`tolva:replan` issue, none of its planned issues is implemented.
