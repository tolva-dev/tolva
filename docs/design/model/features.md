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
- **retired**: removed by the owner through Build; its claims and evidence are deleted with it.

Only the owner moves a feature into `goal` or `retired`. tolva moves `goal` to `invariant` when
every claim passes on the default branch.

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
