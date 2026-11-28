# Learning

Every time a person decides something tolva could not, that decision is a chance to make the next
one unnecessary. tolva compiles human judgment into the model, so over time more work is
deterministic and less needs an agent or a person.

## What is compiled

| Human decision                            | Becomes                                                             |
| ----------------------------------------- | ------------------------------------------------------------------- |
| Overrides a failing verdict and merges    | An exception, or a wider tolerance for that indicator and path      |
| Rejects a passing change                  | A transition check, a rule, or a protected path                     |
| Closes an Improve pull request            | A suppressed fingerprint, or a module setting that stops the signal |
| Answers a review finding with "not a bug" | A suppression for that finding pattern, or a corrected claim        |
| Reports a bug that Verify missed          | A new feature claim, with evidence that reproduces the bug          |
| Chooses an approach in Build              | A note in the knowledge file for future discussions                 |

tolva proposes the compiled form as a pull request to `.tolva/`; the owner approves it like any
other change to the model. Nothing is learned silently.

## Measure of progress

The run log records, per repository and per kind of work, who resolved each decision:

- a deterministic rule,
- an agent,
- a person.

A healthy repository shows the deterministic share rising and the person share falling. That trend
is itself an indicator tolva reports.

## Trust

Trust levels use the same history. A kind of work moves to a higher level when its record shows
few overrides and few reverts over a sustained window, and back down when a breach happens.
