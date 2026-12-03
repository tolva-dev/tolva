# Features

The feature list is the living specification of what a product does. Each feature is backed by
acceptance claims, and each claim by evidence. People own the features and their claims; tolva owns
the evidence.

## Feature

`.tolva/features/<id>.md`:

```markdown
---
id: order-cancel
status: invariant # proposed | goal | invariant | retired
---

# Cancel an order

Users can cancel an open order by id.

## Claims

- Cancelling an open order removes it from `orders list`.
- Cancelling an unknown id exits non-zero and prints the API error.
- Cancelling never sends a request when credentials are missing.
```

Claims are written so they can be checked by running the product: as behavior cases, tests, or
both. A claim no one can check is a note, not a claim.

A claim's behavior cases live next to it in `.tolva/features/<id>.cases.yml`: a command, the exit
code, and text the output must contain. Verify runs the base branch's cases against each head
([claim cases](../stages/verify/runtime.md#claim-cases)). `feature:cases` drafts them for
claims that have none, as a pull request the owner merges.

## Lifecycle

```
proposed ──(owner approves)──► goal ──(all claims pass)──► invariant ──(owner retires)──► retired
                                 │                            │
                         Build implements,              Verify protects:
                         Verify reports progress        tolerance 0
```

- **goal**: approved but not yet true. Its failing claims are the work Build hands to
  implementation; Verify reports progress and does not block other changes on them.
- **invariant**: true and protected. Any change that breaks a claim fails Verify.
- **retired**: removed by the owner; its claims and evidence are deleted with it.

Every move is a pull request against `.tolva/features/`, and merging it is the owner's approval:

- into `goal`: [`feature:propose`](../interfaces/cli/feature.md#featurepropose-id) for a small,
  already clear feature, or [`stage:build`](../interfaces/cli/stage.md#stagebuild-idea-alias-build)
  for the features of an approved spec. Both write new features as `goal` directly: the open pull
  request is the proposal, so neither writes `proposed`, which stays for drafted or hand-written
  features nobody approved yet.
- `goal` to `invariant`: [`feature:promote`](../interfaces/cli/feature.md#featurepromote), run by
  the daemon after each merge, proposes it once every claim passed on the default branch in the
  last `features.promoteAfter` records (default 3), read from the repository's `claim/result`
  events. Those come from `quality:record --runtime` on each recorded default-branch commit, which
  the daemon's record loop runs when the repository sets `record.runtime: true`
  ([`operate:daemon`](../interfaces/cli/operate.md#operatedaemon)); without them nothing is
  promoted. tolva never moves a feature back to `goal`; a person does that by hand.
- into `retired`: [`feature:retire`](../interfaces/cli/feature.md#featureretire-id), which lists
  the evidence that goes with it.

These pull requests come from tolva's branches (`tolva/features/*`, `tolva/build/*`, and the claim
cases proposals of `tolva/claim-cases*`, which may [propose goal claims](../stages/verify/runtime.md#proposed-claims)
for behavior a change added that no claim states), so Verify
gives them origin `build`, never `human`: a feature added, removed, or edited there is
`features/change-needs-owner`, which needs the owner's decision
([verdicts](../interfaces/verdicts.md)) before the pull request can land. A promotion changes only `goal` to `invariant`, which any
origin may do, so it passes.

Claims have no status of their own: a feature's status applies to all of its claims. A claim added
to an `invariant` feature (by `feature:propose` or an approved spec) therefore does not move the
feature back to `goal`, which would drop the protection of the claims that already hold; the
feature stays `invariant`, the pull request says that the new claims are enforced once merged, and
the owner who wants them tracked as work instead moves the feature to `goal` in that pull request.

## Evidence

A test is evidence for a feature when it carries `@feature <id>` in its name or a comment, in any
language. Verify fails a change that removes evidence of an `invariant` feature, and the `features`
module reports `invariant` features no test backs.

Evidence is everything that shows a claim holds: unit tests, end-to-end tests, behavior cases
recorded by Verify. It is machine-owned:

- generated when a claim has none (today: behavior cases drafted by `feature:cases`), or when
  Verify records a case worth keeping;
- linked to the claims it backs, so a failing test points to the feature it threatens;
- pruned when redundant (no mutant it alone kills), obsolete (its code is gone), or slow and
  covered elsewhere;
- regenerated from the claims when needed.

Claims grow with the product's scope; evidence grows and shrinks freely without a person reading it.

## Drafting

`tolva init` drafts a feature list from the README, CLI help, routes, public API, and tests, with
every feature marked `invariant` only if its claims already pass. The owner corrects it in the
setup pull request. The list then doubles as a source for documentation drift checks.
