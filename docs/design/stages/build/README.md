# Build

Build turns an idea into new behavior: new features, new capabilities, changes to what the product
does. Its hard part is not writing code but agreeing on what to build, so Build is centered on a
planning conversation between the owner and tolva that takes as many rounds as it needs.

```
idea ──► discuss ◄──► owner ──► spec ──► plan ──► implement ──► Verify ──► Land
          (rounds)              (agreed) (issues)  (per issue)
```

| Phase     | Who leads                                                | Output                                                                       | Document                               |
| --------- | -------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------- |
| Idea      | Owner, or tolva as a proposal                            | A short statement of a want or a problem                                     | [issues](../../structure/issues.md)    |
| Discuss   | tolva researches and asks; the owner answers and decides | A thread of rounds that narrows the idea                                     | [discussion.md](discussion.md)         |
| Spec      | tolva drafts; the owner approves                         | An agreed spec, and the feature files it adds, changes, or retires as `goal` | [discussion.md](discussion.md#spec)    |
| Plan      | tolva                                                    | Issues, each small enough for one pull request, linked to the spec           | [planning.md](planning.md)             |
| Implement | tolva, one agent per planned issue                       | Pull requests that enter Verify with origin `build`                          | [implementation.md](implementation.md) |

## Trigger

[`stage:build`](../../interfaces/cli/stage.md#stagebuild-idea-alias-build) acts on the issues of
the default branch's repository, proposed by the daemon's `build` loop as two separate work items:

- **A round** (`stage:build`): a `tolva:discussing` idea due a round, a `tolva:spec-approved` idea
  due its next feature step, or a `tolva:features-goal` idea to plan.
- **An implementation** (`stage:build --implement`): an open `tolva:planned` issue whose
  dependencies are closed, while fewer than `build.wip` implementation pull requests are open.

An idea reaches Build only after [triage](../../structure/issues.md) and an owner's
`/tolva discuss`.

## Work it runs

Discussion and planning are judgment; implementing a planned issue is the only work with a recipe.
Each planned issue is one work, [classified](../../work/classification.md) into a work type, and
Build runs that type's recipe when every agent step of it is an `implement-plan` or
`reproduce-bug` edit:

| Work type       | Recipe      | Steps                                                                             |
| --------------- | ----------- | --------------------------------------------------------------------------------- |
| `feature-slice` | `implement` | One `implement-plan` edit                                                         |
| `bug-fix`       | `bugfix`    | `reproduce-bug` edit → `implement-plan` edit → red on the base, green on the head |
| `refactor`      | `refactor`  | `implement-plan` edit → the unchanged tests pass on base and head                 |

| Judgment task   | Phase                        | What it decides                                                        |
| --------------- | ---------------------------- | ---------------------------------------------------------------------- |
| `triage-idea`   | Before Build (`repo:triage`) | The class of a new idea, and whether it duplicates another             |
| `build-round`   | Discuss                      | One round: research, questions, and a spec draft at once               |
| `plan-spec`     | Plan                         | The plan's items, each with its claims, dependencies, type, and budget |
| `classify-work` | Implement                    | A planned issue's work type, only when its text alone can tell         |

## Gates

| Gate          | Rule                                                                                           |
| ------------- | ---------------------------------------------------------------------------------------------- |
| Spec decision | Nothing is planned or implemented before an owner approves the spec with the `spec` decision   |
| Feature files | The owners' merge of the feature pull request approves the `goal` features before any planning |
| Plan checks   | Claim coverage, dependencies without cycles, registered work types, budgets under the cap      |
| Recipe gates  | Each step's checks, the repository tests, and the refusal of a change that weakens tests       |
| Diff budget   | An implementation over its item's budget is not proposed; the idea is planned again            |
| `build.wip`   | At most `build.wip` (default 1) implementation pull requests are open at once                  |

## Output

Issue comments and the running summary during discussion, a pull request of feature files after
approval, one `tolva:planned` issue per plan item, and one pull request per planned issue that
closes it, refers to the idea, says its work type and how to change it, and the recipe's
[evidence](../../work/evidence.md) when it proved more than one passing edit. Done is proven by the
acceptance claims, not by the agent: once every claim of a `goal` feature keeps passing on the
default branch, [`feature:promote`](../../interfaces/cli/feature.md#featurepromote) proposes it as
`invariant`.

## Boundaries

- **Nothing is implemented without an approved spec.** Approval moves its features to `goal`;
  implementation is done when their claims pass and they become `invariant`.
- **Ideas are checked against the [purpose](../../model/purpose.md)** before discussion starts; an
  idea that hits a non-goal says so in the first round.
- **tolva may propose ideas but never approves them.** A proposal is an idea like any other and
  waits for the owner.
- **Discussion state is explicit:** discussing, waiting for the owner, spec approved, parked, dropped.
- **Build never judges its own change.** Its pull requests enter Verify like any other, and the
  claims' cases are left to Verify on the pull request.
