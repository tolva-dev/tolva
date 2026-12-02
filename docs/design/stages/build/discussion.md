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

The discussion runs in the idea's issue ([discussion](../../structure/issues.md#discussion)). Each
round is one `build-round` call that researches, asks, and drafts at once; the running summary
lives in the issue body; and the owners answer with the `spec` decision. Approval records the
decision and stops the rounds.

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

On the next run after approval, `stage:build` reads the approved draft back from the summary (only
when it still digests to the approved revision) and opens a pull request that adds its acceptance
claims to the feature files: new features as `goal`, existing ones gaining the claims they lack. An
`invariant` feature stays `invariant` rather than moving back to `goal`, so the claims that already
hold stay protected; the pull request says its new claims are enforced once merged (claims have no
status of their own, [lifecycle](../../model/features.md#lifecycle)). The pull request renders the
spec and links the idea; merging it is the owners' approval of those features, after which tolva
says so on the idea and [planning](planning.md) starts.
