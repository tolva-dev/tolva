# Verify

Verify decides whether a pull request head is correct, and explains why in a form a person can
check quickly. Once agents write most code, this is where trust is earned and where human
attention goes, so it is the core of tolva.

No single method is enough. Verify combines many methods of different cost and strength, chosen
per change by risk, and stacks them so cheap deterministic evidence comes first.

## What Verify checks

| Check      | Source                                                    | Finds                                                                       |
| ---------- | --------------------------------------------------------- | --------------------------------------------------------------------------- |
| CI         | The repository's own checks on the head                   | Failed checks                                                               |
| Features   | Claims of `invariant` [features](../../model/features.md) | Broken claims and lost evidence; progress on `goal` claims                  |
| Runtime    | [Smoke checks](runtime.md#smoke-run) on the base branch   | Entry points the change broke                                               |
| Runtime    | [Differential checks](runtime.md#differential-testing)    | Outputs that differ between base and head on the same inputs                |
| Indicators | [Quality](../../model/quality.md) history                 | Breaches and drawdowns the change causes, and signals the base did not have |
| Coverage   | The `tolva-coverage` artifact                             | Patch coverage under the configured threshold                               |
| Transition | The change and its origin                                 | A diff over its budget, assertions removed or tests skipped, ignores added  |

Checks only report findings. Whether a finding blocks the pull request, needs a person, or is shown
for information is decided by policy, the same way for every check and for reviews
([verdicts](../../interfaces/verdicts.md)). Removing tests is normal, so by default it is information;
an indicator breach or a broken invariant claim blocks. Silencing a tool instead of fixing what it
found needs a person: a change that adds or widens an entry in an ignore file a module declares
(`ignoreFiles`, such as an advisory in `osv-scanner.toml`) is a `transition/ignores-added`
finding listing each new entry, `decide` by default.

## Where it runs

Verify is split by the CI rule: **gates in CI, everything else local**.

- `stage:verify` is the gate: static, transition, feature, and patch coverage checks, and the
  [claim cases](runtime.md#claim-cases), [smoke checks](runtime.md#smoke-run), and
  [differential checks](runtime.md#differential-testing) the base branch declares, all deterministic. It runs in CI with `--ci`, or locally (where runtime methods need
  the owner's opt-in).
- `stage:review` is the model layer, run locally like an external reviewer (compare CodeRabbit):
  a **code review** for changes by people, Build, and Improve, and a **dependency review** for
  Dependabot and Renovate that reads the dependency's release notes, the diff between the published
  versions, and how this repository uses it. It runs only on heads the gate passed and posts a
  separate `tolva/review` status and a pull request review with line comments.

Both classify the pull request into a [work type](../../structure/recipes.md#pull-requests),
deterministic first (a `/tolva type` answer on it, then the work types' rules over its origin,
Improve rule, dependency jump, labels, and changed file kinds, so an update bot's pull request is a
`dependency-update`; the work type marker of a Build pull request's body, else its planned issue's
type; one bounded `classify-work` call only for a person's free text, never in CI, and only when a
`recipes` config could use the type), record it as
`work/classified` once per head, and apply that type's settings: the review panel, the agents of
the review, refute, and `judge-case` calls, the work type's guidance, and its budget.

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
| CI artifacts                 | When CI publishes them       | [ci-contract.md](../../interfaces/ci-contract.md)   |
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
- **Evidence over opinion.** A finding without a reproducible case or a cited line can ask for a
  decision but never fail a change ([verdicts](../../interfaces/verdicts.md#effect)).
- **Re-verification is scoped.** After a base-only update, methods whose inputs did not change may
  reuse their verdicts when policy allows it.

## Revise

Changes tolva did not produce fail back to Revise, a small producer that fixes failing checks,
conflicts in source files, and accepted review findings, then hands the new head back to Verify.
Changes from Build and Improve go back to their own stage. Policy decides whether Revise may push
to a given author's branch.
