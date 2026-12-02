# Planning

The step of [Build](README.md) between an approved spec and its implementation: once the feature
pull request merged, the next `stage:build` run splits the spec into planned issues.

## Plan

One `plan-spec` call splits the spec into at most eight items, each one reviewable pull request
with the acceptance claims it makes pass, the earlier items it depends on, its
[work type](../../work/classification.md), and its diff budget. Code checks the plan against the
spec ([decomposition](#decomposition)), records it in the running summary (bound to its digest)
before anything is opened, then opens one `tolva:planned` issue per item, fingerprinted
`plan/<idea>/<key>`, as the writer's issue limit allows, so a plan may take several runs to open.
The plan in the summary becomes a checklist of those issues, and once every item has one the idea
is labeled `tolva:planned`. Each planned issue is then [implemented](implementation.md).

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
