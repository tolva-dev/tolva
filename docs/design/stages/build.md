# Build

Build turns an idea into new behavior: new features, new capabilities, changes to what the product
does. Its hard part is not writing code but agreeing on what to build, so Build is centered on a
planning conversation between the owner and tolva that takes as many rounds as it needs.

## Phases

```
idea ──► discuss ◄──► owner ──► spec ──► plan ──► implement ──► Verify ──► Land
          (rounds)              (agreed) (issues)  (per issue)
```

| Phase     | Who leads                                                | Output                                                                       |
| --------- | -------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Idea      | Owner, or tolva as a proposal                            | A short statement of a want or a problem                                     |
| Discuss   | tolva researches and asks; the owner answers and decides | A thread of rounds that narrows the idea                                     |
| Spec      | tolva drafts; the owner approves                         | An agreed spec, and the feature files it adds, changes, or retires as `goal` |
| Plan      | tolva                                                    | Issues, each small enough for one pull request, linked to the spec           |
| Implement | tolva, one agent per planned issue                       | Pull requests that enter Verify with origin `build`                          |

## Discussion rounds

Each round, tolva does one of:

- research: read the code, prior issues, upstream docs, and similar products, and report findings;
- offer options: two or three approaches with their trade-offs and a recommendation;
- ask: the smallest set of questions that blocks progress;
- draft: a spec revision showing what changed since the last round.

The owner replies in free form. tolva keeps a running summary of decisions made and questions
still open at the top of the thread, so either side can resume after days.

A discussion ends when the owner approves a spec, parks the idea, or drops it.

## Spec

The spec is the contract between discussion and implementation:

- the problem and who has it,
- scope and explicit non-goals,
- the chosen approach and rejected alternatives,
- acceptance criteria that can be verified, preferably as test cases or behavior checks
  `tolva verify` can run; they become the claims of the [features](../model/features.md) the spec
  touches,
- open risks.

## Rules

- **Nothing is implemented without an approved spec.** Approval moves its features to `goal`;
  implementation is done when their claims pass and they become `invariant`.
- **Ideas are checked against the [purpose](../model/purpose.md)** before discussion starts; an
  idea that hits a non-goal says so in the first round.
- **tolva may propose ideas but never approves them.** A proposal is an idea like any other and
  waits for the owner.
- **Discussion state is explicit:** discussing, waiting for the owner, spec approved, parked, dropped.

## Where it happens

The discussion runs in the idea's GitHub issue, and planning creates one issue per planned pull
request ([issues](../structure/issues.md)). Each round's research, options, and drafts are judgment
calls; implementing a planned issue is a bounded edit ([LLM boundaries](../structure/llm.md)).

Today [`stage:build`](../interfaces/cli/stage.md#stagebuild-idea-alias-build) takes the rounds
([issues](../structure/issues.md#discussion)): each is one `build-round` call that researches, asks,
and drafts at once; the running summary lives in the issue body; and the owners answer with the
`spec` decision. Approval records the decision and stops the rounds. On the next run `stage:build`
reads the approved draft back from the summary (only when it still digests to the approved
revision) and opens a pull request that adds its acceptance claims to the feature files: new
features as `goal`, existing ones gaining the claims they lack. An `invariant` feature stays
`invariant` rather than moving back to `goal`, so the claims that already hold stay protected; the
pull request says its new claims are enforced once merged (claims have no status of their own,
[lifecycle](../model/features.md#lifecycle)). The pull request renders the spec and links the idea;
merging it is the owners' approval of those features, after which tolva says so on the idea. The
next run plans it: one `plan-spec` call splits the spec into at most eight items, each one
reviewable pull request with the acceptance claims it makes pass, the earlier items it depends
on, its [work type](../structure/recipes.md#classification), and its diff budget. Code checks the
plan against the spec (claim coverage, dependencies without cycles, registered work types, budgets
under the cap; [decomposition](../structure/recipes.md#decomposition)), records it in the running summary (bound to its digest)
before anything is opened, then opens one `tolva:planned` issue per item, fingerprinted
`plan/<idea>/<key>`, as the writer's issue limit allows, so a plan may take several runs to open.
The plan in the summary becomes a checklist of those issues, and once every item has one the idea
is labeled `tolva:planned`. `stage:build --implement` then implements them, one agent per planned
issue: an open planned issue whose dependencies' issues are closed and whose branch
`tolva/build/<idea>-<key>` has no pull request yet is first
[classified](../structure/recipes.md#classification): a person's `/tolva type <work-type>` answer
on it, then the work types' rules over its labels and the files it names, then the type its plan
gave it, then one bounded `classify-work` call when only its text can tell, then `feature-slice`.
Its work type's recipe then runs in a worktree of the default branch: `implement` is one
`implement-plan` edit with the issue, its claims, the approved spec, the goal features, and the
files it names; `bugfix` first has a `reproduce-bug` edit write a failing test, then fixes, then
proves the test red on the base and green on the head; `refactor` requires the unchanged tests to
pass on both sides. Each task gets the work type's guidance as its work-type prompt layer. Done is proven by its acceptance claims, not by the agent: the checks run the repository
tests and refuse a change that weakens tests, and the claims' cases are left to Verify on the pull
request. A passing change within the item's diff budget becomes a pull request through the writer that
closes the planned issue, refers to the idea, and says the work type and how to change it; one over
its budget sends the idea back to planning instead
([decomposition](../structure/recipes.md#decomposition)); a blocked agent comments on the issue; a declined one is recorded. At most
`build.wip` (default 1) implementation pull requests are open at once. Once every claim of a `goal`
feature keeps passing on the default branch,
[`feature:promote`](../interfaces/cli/feature.md#featurepromote) proposes it as `invariant`.

## Undecided

- Whether acceptance criteria become required verdicts in Verify automatically.
