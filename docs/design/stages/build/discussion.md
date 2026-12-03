# Discussion

The first half of [Build](README.md): an idea becomes an approved spec, and the spec's acceptance
claims become `goal` features. Every step here is judgment; nothing is implemented.

## Rounds

Each round, tolva does one of:

- research: read the code, prior issues, upstream docs, and similar products, and report findings;
- offer options: two or three approaches with their trade-offs and a recommendation;
- ask: the smallest set of questions that blocks progress;
- draft: a spec revision showing what changed since the last round.

The owner replies in free form. tolva keeps a running summary of decisions made and questions
still open at the top of the thread, so either side can resume after days.

A discussion ends when the owner approves a spec, parks the idea, or drops it.

## Each run

`stage:build` takes the next round on each open `tolva:discussing` idea (or only the one named)
that is neither parked nor approved, one idea at a time and at most three rounds per run; the
discussion runs in the idea's issue ([discussion](../../structure/issues.md#discussion)). For each
idea it first applies the owners' [`spec`](../../interfaces/decisions.md#topics) answers written
since tolva's latest comment: `drop` closes the idea, `park` swaps `tolva:discussing` for
`tolva:parked`, and `approve` (only while the body records a spec draft) labels it
`tolva:spec-approved`, which stops the rounds; each then comments who chose what.

Otherwise a round is due when there was none yet, or someone with write access commented since
tolva's latest comment. The round is one `build-round` call that researches, asks, and drafts at
once, with the context from the default branch and the issue, under the `agents.budget` budgets
(work `build`; a spent daily budget defers the idea). It writes the running summary into the issue
body (decisions made, open questions, the spec draft and its revision) and posts one round comment
with the questions, a `/tolva choose <n><letter>` command per option, and the `spec` commands.
Every write goes through the writer.

## Spec

The spec is the contract between discussion and implementation:

- the problem and who has it,
- scope and explicit non-goals,
- the chosen approach and rejected alternatives,
- acceptance criteria that can be verified, preferably as test cases or behavior checks
  `tolva verify` can run; they become the claims of the [features](../../model/features.md) the spec
  touches,
- open risks.

## Feature files

Each open `tolva:spec-approved` idea without `tolva:features-goal` then takes its next feature
step, read from the pull requests of its branch `tolva/build/features-<idea>`:

| Feature pull request | Step                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| None yet             | The spec draft is read back from the running summary, only when it digests to the approved revision. A commit on the default branch adds its acceptance claims to the feature files: a new feature becomes a file with status `goal`, and an existing one gains the claims it lacks. A `proposed` or `retired` feature becomes `goal`; a `goal` or `invariant` one keeps its status, and one that already has every claim is left alone. The writer opens a pull request that renders the spec and the features it touches and refers to the idea, which is labeled `tolva:features-proposed` |
| Open                 | The idea is labeled when the label is missing; otherwise it waits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Merged               | The idea is labeled `tolva:features-goal`, and a comment says the goal features are in and planning comes next                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Closed unmerged      | It waits while the idea is labeled; removing `tolva:features-proposed` proposes again                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

An `invariant` feature stays `invariant` rather than moving back to `goal`, so the claims that
already hold stay protected; its pull request says the new claims are enforced once merged (claims
have no status of their own, [lifecycle](../../model/features.md#lifecycle)). Merging the pull
request is the owners' approval of those features
([`feature:propose`](../../interfaces/cli/feature.md#featurepropose-id) describes the same
approval), after which [planning](planning.md) starts.
