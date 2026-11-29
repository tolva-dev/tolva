# Model

The stages describe how work moves. The model describes what that work is for: what a repository
should be, so tolva knows what to protect and what to improve.

## Layers

```
Purpose                  why the product exists, for whom, which qualities matter most
  │
  ├─ Features            the approved list of what the product does, with acceptance claims
  │    └─ Evidence       tests and recorded cases that back the claims; machine-owned, disposable
  │
  └─ Quality aspects     reliability, security, maintainability, ...
       └─ Indicators     proxy measurements with a high-water mark, a drawdown tolerance, a trend
            └─ Signals   the gap between an indicator and its target, split into fixable pieces
```

| Layer                          | Owned by                         | Changes                                    | Document                                         |
| ------------------------------ | -------------------------------- | ------------------------------------------ | ------------------------------------------------ |
| Purpose                        | The owner                        | Rarely                                     | [purpose.md](purpose.md)                         |
| Features                       | The owner approves; tolva drafts | When the product changes                   | [features.md](features.md)                       |
| Evidence                       | tolva                            | Constantly; generated, pruned, regenerated | [features.md](features.md)                       |
| Quality aspects and indicators | Modules measure; Purpose weights | Every merge                                | [quality.md](quality.md)                         |
| Signals                        | Modules                          | Every check                                | [../system/modules.md](../interfaces/modules.md) |

People own the top: what the product is for and what it does. Machines own everything below:
the evidence, the measurements, and the code. A person reviews a change to the features, not the
code that implements it.

## How the stages use the model

| Stage   | Works on                                                                                                        |
| ------- | --------------------------------------------------------------------------------------------------------------- |
| Build   | Adds, changes, or retires features, checked against the purpose                                                 |
| Improve | Keeps indicators trending up, buying the dips the purpose cares about most                                      |
| Verify  | Features must not regress; indicators must stay within tolerance; the change itself must pass transition checks |
| Land    | Commits a state where all of the above hold                                                                     |

## State checks and transition checks

Verify asks two kinds of questions:

- **State checks** judge the repository after the change: do the features still hold, are the
  indicators within tolerance. They come from the model.
- **Transition checks** judge the change itself: does it do what it claims and nothing else, is it
  within its size budget, did it weaken tests, does it touch protected paths. They come from the
  change and its origin, not from the model.

## Learning

Human decisions are compiled into the model over time, so the share of work needing an agent or a
person shrinks. See [learning.md](learning.md).
