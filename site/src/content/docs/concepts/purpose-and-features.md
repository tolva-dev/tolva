---
title: Purpose and features
description: The purpose weights the qualities; features and their claims say what the product does and must keep doing.
sidebar:
  order: 1
---

People own the top of the model: what the product is for and what it does. tolva owns everything
below: the evidence, the measurements, and the code. You review changes to the features, not the
diffs that implement them.

## Purpose

`.tolva/purpose.md` states why the repository exists and what matters in it. It is short, written
by you, and changes rarely. `tolva init` drafts it; you correct it in the setup pull request.

```markdown
# Purpose

A CLI for trading on bitFlyer from the terminal, for individual traders.

## Users and use

People who place and monitor orders by hand or from shell scripts.

## Qualities

- security: critical # credentials and orders; never regress
- reliability: high # a failed order must never look successful
- maintainability: normal
- performance: low

## Non-goals

A trading bot, a GUI, other exchanges.
```

| Weight     | Meaning                                | Default tolerance                  |
| ---------- | -------------------------------------- | ---------------------------------- |
| `critical` | Must never get worse                   | Drawdown 0                         |
| `high`     | Small, short dips only                 | Tight drawdown, short trend window |
| `normal`   | Dips are fine while the trend is up    | Moderate drawdown                  |
| `low`      | Measured and reported, rarely acted on | Wide drawdown, no escalation       |

The weights set the default [indicator](signals-and-indicators.md) tolerances, the order in which
Improve fixes things, and which ideas Build accepts for discussion. `tolva purpose:show` prints the
parsed purpose, and `tolva status` shows where the repository stands against it.

## Features

`.tolva/features/<id>.md` is one feature of the product, with **claims**: statements that can be
checked by running the product.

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
```

| Status      | Means                                                                       |
| ----------- | --------------------------------------------------------------------------- |
| `proposed`  | Drafted or hand-written, not approved yet                                   |
| `goal`      | Approved but not yet true; Verify reports progress and does not block on it |
| `invariant` | True and protected: a change that breaks one of its claims fails Verify     |
| `retired`   | Removed by you, with its claims and evidence                                |

Every move is a pull request against `.tolva/features/`, and merging it is your approval:

- `tolva feature:propose` writes a small, clear feature as `goal`; Build writes the features of an
  approved spec the same way.
- `tolva feature:promote` proposes `goal` → `invariant` once every claim passed on the default
  branch in the last few records (`features.promoteAfter`, default 3). The daemon's `promote` loop
  runs it; the claims' results come from the `record` loop with `record.runtime: true`.
- `tolva feature:retire` retires a feature and lists the evidence that goes with it.

A feature change in a pull request that a person did not write (tolva's, a bot's) needs your
decision before it can land. tolva never moves a feature back to `goal`; you do that by hand.

## Evidence

Evidence is what shows a claim holds, and it is machine-owned:

- **Tests**: a test is evidence for a feature when its name or a comment carries `@feature <id>`, in
  any language. Verify fails a change that removes evidence of an `invariant` feature.
- **Claim cases**: `.tolva/features/<id>.cases.yml`, commands with an expected exit code and output,
  run by Verify on every pull request. `tolva feature:cases` drafts them for claims that have none,
  as a pull request. See [runtime verification](../guides/runtime-verification.md#claim-cases).

The commands are in the [CLI reference](../reference/cli.md#feature).
