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
| Improve's fix agent declines a candidate  | A suppressed fingerprint, proposed with the agent's reason          |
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

The record is [`operate:rates`](../interfaces/cli/operate.md#operaterates): per repository, origin,
and Improve rule, the pull requests opened, merged, closed unmerged, and reverted, how often a
verdict needed a person and how often the answer was accept. A kind of work is an origin, or for
Improve an origin and a rule, so one noisy rule never lowers the trust of the others.

A trust level proposal reads those numbers and nothing else:

- **Raise** when, over the window (90 days by default), enough pull requests were decided (merged
  plus closed) to mean something, `revertRate` is near zero, `overrideRate` is low, and
  `mergeRate` is high; a rule whose pull requests people keep closing is a learning signal, not a
  trust signal.
- **Lower** when a revert or a rejected verdict lands on work already at the higher level.
- **Hold** while the counts are too small; a rate over three pull requests says nothing.

The thresholds are policy, not code. tolva never changes a trust level by itself: a proposal is a
policy pull request that quotes the rows it relied on (the `--json` output), and the owner merges or
closes it like any other change to `.tolva/`. Today nothing opens such a pull request; the numbers
are there for the owner and for that later proposal.
