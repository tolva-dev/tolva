# Quality

Quality is tracked per aspect, through indicators that modules measure. Indicators are proxies:
they approximate something that matters, so tolva wants them trending up, not perfect. A drawdown is
fine while the trend holds.

## Aspects

tolva groups indicators by the quality characteristics of ISO/IEC 25010, so the purpose can weight
them and modules have an agreed place:

| Aspect                 | Example indicators                                                           |
| ---------------------- | ---------------------------------------------------------------------------- |
| Functional suitability | Feature claims passing, acceptance coverage of goals                         |
| Reliability            | Test pass rate, flaky tests, error handling findings                         |
| Security               | Vulnerable dependencies, SAST findings, workflow hardening                   |
| Maintainability        | Coverage of changed code, complexity, duplication, unused code, type escapes |
| Performance efficiency | Benchmarks, bundle or binary size                                            |
| Compatibility          | Public API breaks, schema breaks, supported runtimes                         |
| Usability              | Accessibility findings, documentation completeness                           |
| Portability            | Unsupported platforms or images                                              |

License compliance and repository conformance sit under security and maintainability.

## Indicator

```yaml
id: maintainability/coverage
direction: up # up or down is better
value: 58.2 # on the latest default-branch commit
high: 62.0 # high-water mark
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
- **Tolerances come from the purpose** ([purpose.md](purpose.md)) unless an indicator overrides them.

## Improve buys the dip

Improve ranks indicators by how close they are to a breach, weighted by the aspect's importance in
the purpose. Most dips are recovered by Improve before anyone is asked; a person is involved only
when a breach happens or the owner wants a different trade-off.

## History

Every merge to the default branch records each indicator's value. Drawdown and trend are computed
from this history, so local runs and CI share it: it lives in `indicators.jsonl` on the orphan
branch `tolva/history`, written by `quality:record` and read by `quality:check`.
