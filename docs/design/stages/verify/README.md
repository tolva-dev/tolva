# Verify

Verify decides whether a pull request head is correct, and explains why in a form a person can
check quickly. Once agents write most code, this is where trust is earned and where human
attention goes, so it is the core of tolva.

No single method is enough. Verify combines many methods of different cost and strength, chosen
per change by risk, and stacks them so cheap deterministic evidence comes first.

## What Verify checks

| Check      | Source                                                    | Fails when                                                                                          |
| ---------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Features   | Claims of `invariant` [features](../../model/features.md) | Any claim breaks                                                                                    |
| Indicators | [Quality](../../model/quality.md) history                 | The change causes a drawdown or trend breach                                                        |
| Transition | The change and its origin                                 | It does more or other than it claims, weakens tests, exceeds its budget, or touches protected paths |

Feature claims of `goal` features are reported as progress, never as failures.

## Where it runs

Verify is split by the CI rule: **gates in CI, everything else local**.

- `stage:verify` is the gate: static, transition, feature, and patch coverage checks, all
  deterministic. It runs in CI with `--ci`, or locally.
- `stage:review` is the model layer, run locally like an external reviewer (compare CodeRabbit):
  a **code review** for changes by people, Build, and Improve, and a **dependency review** for
  Dependabot and Renovate that reads the dependency's release notes, the diff between the published
  versions, and how this repository uses it. It runs only on heads the gate passed and posts a
  separate `tolva/review` status and a pull request review with line comments.

## Methods

| Family  | What it proves                                                                | Runs in                          | Document                 |
| ------- | ----------------------------------------------------------------------------- | -------------------------------- | ------------------------ |
| Static  | The code is well-formed, safe, and within declared limits, without running it | PR CI                            | [static.md](static.md)   |
| Runtime | The system behaves as expected when it runs                                   | Local, or CI for existing suites | [runtime.md](runtime.md) |
| Model   | The change does what it claims, and nothing else, by reasoning over it        | Local                            | [model.md](model.md)     |
| Human   | The owner agrees, using the report to spend as little attention as possible   | —                                | [report.md](report.md)   |

Which methods a change needs is decided by [selection.md](selection.md).

## Inputs

| Input                        | Always                       | From                                                |
| ---------------------------- | ---------------------------- | --------------------------------------------------- |
| The head commit and its diff | Yes                          | The pull request                                    |
| CI artifacts                 | When CI publishes them       | [ci-contract.md](../../system/ci-contract.md)       |
| Repository knowledge         | When `repo:init` recorded it | `.tolva/config.yml`, `.tolva/knowledge.md`          |
| Acceptance criteria          | Build changes                | The approved spec                                   |
| The signal and its rule      | Improve changes              | The signal fingerprint                              |
| The base commit              | Yes                          | For differential methods that compare base and head |

## Order

```
static (CI) ──► runtime ──► model ──► report ──► human (when policy requires)
   cheap,          real          judgment,       attention,
   deterministic   behavior      evidence-bound  minimized
```

A failing layer stops the later ones, so expensive methods never run on a change that does not build.

## Invariants

- **Verdicts are bound to a commit.** A new head invalidates every verdict on the old one.
- **Verify never writes code**, so it never grades its own work.
- **Evidence over opinion.** A failing verdict without a reproducible case or a cited line is
  downgraded to a comment.
- **Re-verification is scoped.** After a base-only update, methods whose inputs did not change may
  reuse their verdicts when policy allows it.

## Revise

Changes tolva did not produce fail back to Revise, a small producer that fixes failing checks,
conflicts in source files, and accepted review findings, then hands the new head back to Verify.
Changes from Build and Improve go back to their own stage. Policy decides whether Revise may push
to a given author's branch.
