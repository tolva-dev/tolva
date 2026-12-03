# Verify

Verify decides whether a pull request head is correct, and explains why in a form a person can
check quickly. Once agents write most code, this is where trust is earned and where human
attention goes, so it is the core of tolva.

No single method is enough. Verify combines many methods of different cost and strength, chosen
per change by risk, and stacks them so cheap deterministic evidence comes first.

## Trigger

Every new pull request head, whatever produced it. Verify is split by the CI rule: **gates in CI,
everything else local**.

- `stage:verify` is the gate: static, transition, feature, and patch coverage checks, and the
  [claim cases](runtime.md#claim-cases), [smoke checks](runtime.md#smoke-run), and
  [differential checks](runtime.md#differential-testing) the base branch declares, all
  deterministic. It runs in CI with `--ci`, or locally (where runtime methods need the owner's
  opt-in).
- `stage:review` is the model layer, run locally like an external reviewer: the daemon's `review`
  loop proposes it for every open pull request head, and it runs only on heads the gate passed.

## Work it runs

Verify runs no edit work: it never changes the pull request, so no recipe runs as steps here.

### Work types of pull requests

Both commands [classify](../../work/classification.md#pull-requests) the pull request into a work
type only to choose the settings of their judgment calls. Classification is deterministic first: a
`/tolva type` answer on the pull request, then the work types' rules over its origin, Improve rule,
dependency jump, labels, and changed file kinds (an update bot's pull request is a
`dependency-update`, an Improve one a `signal-fix`), then the work-type marker a Build pull request
carries. One bounded `classify-work` call types a person's pull request only when nothing else
did, never in CI, and only when a `recipes` config could use the type. The type is recorded as
`work/classified` once per head, and its [configuration](../../work/configuration.md) applies: the
review panel, the agents of the review, refute, and `judge-case` calls, the work type's guidance,
and its budget.

A release candidate (the `release` type, from tolva's release branch) is verified more strictly:
against the last release tag rather than the merge base, with a pack → install → load smoke of its
package and an approval the owner always gives ([release](../release.md#strict-verification)).

### Judgment tasks

| Task kind           | Command        | What it judges                                                                                                  |
| ------------------- | -------------- | --------------------------------------------------------------------------------------------------------------- |
| `review`            | `stage:review` | A code review of a change by a person, Build, or Improve                                                        |
| `dependency-review` | `stage:review` | An update bot's change, with the release notes, the upstream diff, and how this repository uses it              |
| `refute`            | `stage:review` | Each finding, before it counts; alone or as a [panel](model.md#evidence-rules)                                  |
| `judge-case`        | `stage:verify` | The output of a claim case that needs judgment; never under `--ci`                                              |
| `classify-work`     | both           | A person's pull request that nothing else typed                                                                 |
| `judge-tradeoff`    | `stage:verify` | Whether the stated intent justifies a neutral [trade-off](tradeoff.md#intent-check); opt-in, never under `--ci` |

## Gates

| Check      | Source                                                    | Finds                                                                       |
| ---------- | --------------------------------------------------------- | --------------------------------------------------------------------------- |
| CI         | The repository's own checks on the head                   | Failed checks                                                               |
| Features   | Claims of `invariant` [features](../../model/features.md) | Broken claims and lost evidence; progress on `goal` claims                  |
| Runtime    | [Smoke checks](runtime.md#smoke-run) on the base branch   | Entry points the change broke                                               |
| Runtime    | [Differential checks](runtime.md#differential-testing)    | Outputs that differ between base and head on the same inputs                |
| Indicators | [Quality](../../model/quality.md) history                 | Breaches and drawdowns the change causes, and signals the base did not have |
| Coverage   | The `tolva-coverage` artifact                             | Patch coverage under the configured threshold                               |
| Transition | The change and its origin                                 | A diff over its budget, assertions removed or tests skipped, ignores added  |
| Trade-off  | Every indicator's delta, weighed by the base's purpose    | The net change; lowers a finding an offsetting rule justifies               |
| Review     | `stage:review`                                            | Findings that survived refutation                                           |

Checks only report findings. Whether a finding blocks the pull request, needs a person, or is shown
for information is decided by policy, the same way for every check and for reviews
([verdicts](../../interfaces/verdicts.md)). Removing tests is normal, so by default it is information;
an indicator breach or a broken invariant claim blocks. Silencing a tool instead of fixing what it
found needs a person: a change that adds or widens an entry in an ignore file a module declares
(`ignoreFiles`, such as an advisory in `osv-scanner.toml`) is a `transition/ignores-added`
finding listing each new entry, `decide` by default.

### Methods

| Family  | What it proves                                                                | Runs in                          | Document                 |
| ------- | ----------------------------------------------------------------------------- | -------------------------------- | ------------------------ |
| Static  | The code is well-formed, safe, and within declared limits, without running it | PR CI                            | [static.md](static.md)   |
| Runtime | The system behaves as expected when it runs                                   | Local, or CI for existing suites | [runtime.md](runtime.md) |
| Model   | The change does what it claims, and nothing else, by reasoning over it        | Local                            | [model.md](model.md)     |
| Human   | The owner agrees, using the report to spend as little attention as possible   | —                                | [report.md](report.md)   |

Which methods a change needs is decided by [selection.md](selection.md).

### Trade-off

The checks above judge one indicator each. The [trade-off](tradeoff.md) weighs them together: every
delta base → head (informational metrics included) normalized by its scale and weighted by the base
branch's purpose, summed to a net score classed `improved`, `neutral`, or `worse`. Offsetting rules
in the base branch's `verify.tradeoff` may lower a finding's effect when the trade-off justifies it,
never silently and never raising one; a neutral net that no rule settles asks the owner a `tradeoff`
decision. No model takes part.

### Inputs

| Input                        | Always                       | From                                                |
| ---------------------------- | ---------------------------- | --------------------------------------------------- |
| The head commit and its diff | Yes                          | The pull request                                    |
| CI artifacts                 | When CI publishes them       | [ci-contract.md](../../interfaces/ci-contract.md)   |
| Repository knowledge         | When `repo:init` recorded it | `.tolva/config.yml`, `.tolva/knowledge.md`          |
| Acceptance criteria          | Build changes                | The approved spec                                   |
| The signal and its rule      | Improve changes              | The signal fingerprint                              |
| The base commit              | Yes                          | For differential methods that compare base and head |

### Order

```
static (CI) ──► runtime ──► model ──► report ──► human (when policy requires)
   cheap,          real          judgment,       attention,
   deterministic   behavior      evidence-bound  minimized
```

A failing layer stops the later ones, so expensive methods never run on a change that does not build.

## Output

A verdict on the exact head, posted as the `tolva/verify` status by the gate and the `tolva/review`
status by the review, each with a [report](report.md): one comment for Verify, and a pull request
review with line comments for the review. Land reads both. A failed change goes back to the stage
that produced it, or to [Revise](../revise.md).

## Boundaries

- **Verdicts are bound to a commit.** A new head invalidates every verdict on the old one.
- **Verify never writes code**, so it never grades its own work.
- **Evidence over opinion.** A finding without a reproducible case or a cited line can ask for a
  decision but never fail a change ([verdicts](../../interfaces/verdicts.md#effect)).
- **Re-verification is scoped.** After a base-only update, methods whose inputs did not change may
  reuse their verdicts when policy allows it.
