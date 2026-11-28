# Purpose

The purpose states why a repository exists and what matters in it. It is short, written by the
owner, and changes rarely. tolva uses it as the tie-breaker for every trade-off it would otherwise
have to ask about.

## Contents

`.tolva/purpose.md`:

```markdown
# Purpose

A CLI for trading on bitFlyer from the terminal, for individual traders.

## Users and use

People who place and monitor orders by hand or from shell scripts.

## Qualities

- security: critical # credentials and orders; never regress
- reliability: high # a failed order must never look successful
- compatibility: high # scripts depend on the output format
- maintainability: normal
- performance: low

## Non-goals

A trading bot, a GUI, other exchanges.
```

## What it drives

| Decision             | How the purpose decides it                                                         |
| -------------------- | ---------------------------------------------------------------------------------- |
| Indicator tolerances | Each quality weight maps to default drawdown tolerances ([quality.md](quality.md)) |
| Improve priority     | Gaps in heavily weighted qualities are fixed first                                 |
| Verify selection     | Heavily weighted qualities add methods to every change that touches them           |
| Build proposals      | An idea is checked against users, use, and non-goals before discussion starts      |
| Escalation           | Breaching a critical quality always needs a person                                 |

## Weights

| Weight   | Meaning                                | Default tolerance                  |
| -------- | -------------------------------------- | ---------------------------------- |
| critical | Must never get worse                   | Drawdown 0                         |
| high     | Small, short dips only                 | Tight drawdown, short trend window |
| normal   | Dips are fine while the trend is up    | Moderate drawdown                  |
| low      | Measured and reported, rarely acted on | Wide drawdown, no escalation       |

Weights are defaults, not a cage: any indicator can override its tolerance in `.tolva/config.yml`.

## Drafting

`tolva init` drafts the purpose from the README, manifests, and code, and opens it in the setup
pull request for the owner to correct. Until the owner approves it, tolva uses `normal` for every
quality.
