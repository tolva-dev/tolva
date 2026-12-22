# Quality

Quality is tracked per aspect, through indicators that modules measure. Indicators are proxies:
they approximate something that matters, so tolva wants them trending up, not perfect. A drawdown is
fine while the trend holds.

## Aspects

tolva groups indicators by the quality characteristics of ISO/IEC 25010, so the purpose can weight
them and modules have an agreed place. Every rule of a module is an indicator in its rule's aspect;
the [indicator reference](../../../site/src/content/docs/reference/indicators.md) lists the built-in
ones. The last column names indicators a plugin could add; tolva does not measure them.

| Aspect                 | Built-in indicators                                                                                                                                 | Examples not built in                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Functional suitability | Invalid feature definitions, invariant claims without evidence                                                                                      | Acceptance coverage of goals            |
| Reliability            | Flaky tests, shellcheck, actionlint, and hadolint findings, workflow and CI configuration problems                                                  | Test pass rate, error handling findings |
| Security               | Vulnerable dependencies, SAST findings, committed secrets, workflow hardening, runtimes past end of life                                            | Dependency freshness                    |
| Maintainability        | Line coverage, type escapes, functions over the complexity or length budget, duplicated blocks, long files, unused code, size and complexity totals | Duplication as a total                  |
| Performance efficiency | Slow tests, duplicate package versions in lockfiles                                                                                                 | Benchmarks, bundle or binary size       |
| Compatibility          | Dependencies with a license not allowed or unknown, packages without a license                                                                      | Public API breaks, schema breaks        |
| Usability              | Broken documentation links, missing README sections, missing community files                                                                        | Accessibility findings                  |
| Portability            | None                                                                                                                                                | Unsupported platforms or images         |

Most built-in indicators count a rule's signals; `coverage/lines` and `types/escapes` measure a
value, and the size and complexity totals are raw values, recorded but never judged
([measured values](../../support.md#measured-values)). Coverage of changed code is
judged per change by Verify, not recorded as an indicator.

## Indicator

```yaml
id: coverage/lines
direction: up # up or down is better
value: 58.2 # on the latest default-branch commit
best: 62.0 # high-water mark
tolerance: 3.0 # allowed drawdown from the high-water mark
trend: { window: 30, slope: +0.08 } # over the last 30 merges
target: 80 # optional; a goal, never a gate
```

## Rules

- **No per-change gate.** A change may move an indicator in the wrong direction. The report shows
  the move, the drawdown, and the trend.
- **Two breaches need attention:** the drawdown from the high-water mark exceeds the tolerance, or
  the trend over the window turns the wrong way in a sustained way: at least ten recorded values and a net decline beyond half the tolerance. Shorter or smaller declines are dips. Verify fails the change that causes a breach, and
  Improve prioritizes the indicator.
- **High-water marks move only up.** A new best value raises the mark; a ratchet is an indicator
  with tolerance 0.
- **Targets are goals.** An indicator below its target makes Improve work towards it, in small
  steps within its budget; it never blocks a change on its own.
- **Tolerances come from the purpose** ([purpose.md](purpose.md)): the weight of the indicator's aspect.
- **Raw values are not judged.** An informational indicator, such as lines of code, has no
  tolerance: it is charted with its trend and never near or in breach, since growth is not decay.
- **Size is judged per unit of change.** A raw value that grows with the code base, such as lines
  of code or a complexity total, is size-like (`kind: size`): the trade-off of work that adds
  capability, and every recorded commit, scores it by its move beyond growing at the earlier
  density of lines of code, not by its delta
  ([size-like indicators](../stages/verify/tradeoff.md#size-like-indicators)).

## Improve buys the dip

Improve ranks indicators by how close they are to a breach, weighted by the aspect's importance in
the purpose. Most dips are recovered by Improve before anyone is asked; a person is involved only
when a breach happens or the owner wants a different trade-off.

## History

Every merge to the default branch records each indicator's value. Drawdown and trend are computed
from this history, so local runs and CI share it: it lives in `indicators.jsonl` on the orphan
branch `tolva/history`, written by `quality:record` and read by `quality:check`. In a repository with
[packages](packages.md), each line also holds every package's values, and each package has its own
high-water marks and trends.

## Aspect scores

Indicators are judged one by one; the aspects are compared over time. Each recorded commit scores
each indicator's move from the commit before by the per-change
[trade-off](../stages/verify/tradeoff.md#repository-level) scales and the purpose's weights,
size-like indicators against the commit's growth, so an
aspect has a running score over a window of commits, the repository a net with a trend, and two
aspects moving opposite ways show which one pays for the other, such as maintainability rising
while performance falls. The scores explain the trend; they gate nothing.
