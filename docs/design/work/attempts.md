# Attempts

An attempt is one try of a task. The runner calls `execute(attempt?)`; an attempt strategy calls it
once per attempt with `{ index }`, the binding of an agent step is built per attempt with that
index (so each attempt can have its own worktree or agent), and every `agent/task` and
`agent/report` of the attempt carries `attempt: <index>`. The single attempt passes no index and
records exactly what it did before attempts existed. A strategy returns one step record, with the
`attempt` it kept and the `agent` that ran it, and records one `attempt/result`
([run log](../structure/run-log.md#kinds)).

| Strategy | Where                                    | What it does                                                                                                                        |
| -------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| single   | `attempts/strategy.ts` (`singleAttempt`) | Runs the step once; the default                                                                                                     |
| `retry`  | `attempts/retry.ts`                      | Runs the step again while it fails, up to `attempts`; the last attempt is the record                                                |
| `bestOf` | `attempts/best-of.ts`                    | Runs up to `attempts` edits one after another, each in its own worktree, and keeps one in code (below)                              |
| panel    | `commands/stage/review/panel.ts`         | Judgment: several agents review, the findings are merged, and the members refute what they did not report; combined in code (below) |

- **Best-of-N and retry in a work.** `editAttempts` (`attempts/edit-run.ts`) is the attempt hook
  Build and Improve pass to `runRecipe`: it reads the step's task kind in `settings.attempts`
  ([configuration](configuration.md)) and `editAttempt` (`attempts/choose.ts`) turns `retry: N` into
  N more tries and `bestOf: N` into N attempts. Under a strategy, `attemptTrees(path, base)` gives
  every attempt its own detached worktree of the base holding the work so far (earlier steps' edits
  included), the binding works there (`cwd(attempt)`), and `adopt(k)` makes the kept attempt the
  work's worktree before the next step runs. Each attempt is judged by the step's own gate (its
  checks and required evidence). Once every attempt has run, the passing ones are measured in
  their own worktrees, and only when two or more passed, since a lone passing attempt is kept
  anyway and measuring costs a full quality check: `productDiffLines` (product lines changed with
  test files left out) and the new signals (`attempts/signals.ts`): the stage's own measurement
  (`signalProbe`, the repository's checks as `signalsIn` runs them, which Improve's checks already
  use) counts the signal fingerprints the attempt's tree has that the work's worktree (the base
  plus earlier steps' kept edits) does not; the work's worktree is measured once per step. A fresh
  worktree has no installed dependencies, so a check that needs them can fail there: a measurement
  that fails is **missing**, never 0 (`attempt/result` leaves `newSignals` out and the evidence
  says "signals not measured"). The kept attempt is the first by `pickAttempt` (`@tolva/core`):
  a passing gate, then the fewest new signals, a missing count after every measured one, then the
  smallest product diff, then the earliest.
  A retry keeps its last attempt.
- **Panels.** Review and refute run as judgment calls, not recipe steps (#316), so the panel is a
  review function a caller chooses (`ReviewRequest.panel`, the members as `AgentChoice`s, each
  resolved by the picker's `chosen`; members whose runner is not available are left out, and with
  fewer than two the review runs as before). `stage:review` sets it from the
  [pull request's work type](classification.md#pull-requests): the members of its `attempts.review` panel, else of
  its `attempts.refute` panel. Each member reviews; findings are merged by
  fingerprint; each finding is refuted by the members that did not report it, one round per
  member. Two or more members reporting a finding count as one confirmation. `panelVerdict`
  (`@tolva/core`) keeps a finding only when every member that answered confirms it (the
  [evidence rule](../stages/verify/model.md#evidence-rules)); a unanimous refutation drops it, and a
  split makes it `disputed`: a `review/disputed` finding whose default effect is `decide` when
  high, so disagreement asks a person instead of blocking ([verdicts](../interfaces/verdicts.md)).
- **Budgets.** Every attempt's calls are recorded as they end and count against the daily budgets
  like any other call. One work also counts every attempt of every step against its
  `recipes.<workType>.budget` (`workSpend` in `runtime/limits/work.ts`): each call's cost is capped
  by what is left of it (`withinWork`), a step that starts with it spent fails without a call, and
  before every attempt after the first the strategy asks whether another attempt as costly as the
  costliest so far still fits today's budgets and the work's; when it does not, the remaining
  attempts are skipped and `attempt/result` says how many and why. A panel asks the daily budget
  the same before each extra review and each refutation round after the first, counting what it
  spent so far. A single review (no panel) holds to `budget.calls` too: its review call always
  runs, as a panel's first review does, and it refutes at most `calls - 1` findings; the others
  are left unverified, so they do not count.
- **Choice.** With no strategy configured for a kind, a step runs once in the work's worktree and
  records what it did before; with no `panel`, the review runs one reviewer and one refuter.
