---
title: Signals, modules, and indicators
description: Modules measure the repository; rules turn measurements into signals; indicators track each quality over time.
sidebar:
  order: 2
---

Work in tolva starts because a deterministic check found something, never because an agent was asked
to look around.

## Modules and rules

A **module** measures one concern (unused code, workflow hardening, coverage, vulnerable
dependencies, …). Its **rules** turn what it measured into signals. A module reads the repository's
files, the reports CI publishes (coverage, JUnit, SARIF, SBOM), or local analysis tools run at a
pinned version. A module whose requirements are missing is skipped with the reason, and the others
still run.

Every built-in module and rule is in the [modules reference](../reference/modules.md). Repositories
add their own pattern rules in `.tolva/config.yml`, and plugins add modules
([writing plugins](../guides/plugins.md)).

```sh
tolva repo:modules   # which modules apply here, and what each needs
tolva check          # measure the working tree and list signals
```

## Signals

A signal is one piece of a gap: a broken rule at one place, or part of the distance between an
indicator and its target.

```yaml
rule: unused/export
target: src/legacy/format.ts
value: { exports: [formatDate] }
fingerprint: 3f9c… # stable across runs: deduplicates work and remembers rejected fixes
fixable: deterministic # deterministic | agent | none
```

| `fixable`       | What happens                                                            |
| --------------- | ----------------------------------------------------------------------- |
| `deterministic` | The rule's own fix repairs it, with no model call (`tolva quality:fix`) |
| `agent`         | Improve hands it to a coding agent with the rule's brief                |
| `none`          | Reported in a `tolva:report` issue (`repo:ledger`) for a person         |

On a pull request, a signal the base did not have is a `signals/new` finding: shown in the report,
but not blocking by default, because the indicator it feeds already carries a tolerance.

## Indicators

An indicator is a measured proxy for a quality, grouped by aspect (reliability, security,
maintainability, …) and weighted by the [purpose](purpose-and-features.md#purpose):

```yaml
id: maintainability/coverage
direction: up
value: 58.2 # on the latest default-branch commit
high: 62.0 # high-water mark, only moves up
tolerance: 3.0 # allowed drawdown from the high-water mark
target: 80 # optional; a goal, never a gate
```

- **Trending up beats perfect.** A change may move an indicator the wrong way; the report shows the
  move. Within tolerance it is a _dip_, and Improve buys it back.
- **Two things are a breach:** the drawdown from the high-water mark exceeds the tolerance, or the
  trend declines in a sustained way. Verify fails the change that causes a breach.
- **History is shared.** Each merge records every indicator in `indicators.jsonl` on the orphan
  branch `tolva/history`, written by `quality:record`, so local runs and CI compare against the
  same marks.

Tolerances follow the weight the purpose gives the indicator's aspect, so raising or lowering a
weight is how you trade one quality against another. `tolva status` shows each indicator's value,
tolerance, and status, and the [web UI](../guides/web-ui.md) charts them.

`tolva quality:tradeoff` reads the same history per aspect: each recorded commit scores every
indicator's move by the trade-off scales and the purpose's weights, giving each aspect a running
score, the repository a net with a trend, and the pairs of aspects that moved opposite ways, so you
see which quality paid for which.
