# Attempts

An attempt is one try of a task. Every step that runs goes through an attempt strategy; with none
configured for its task kind, a step runs once in the work's worktree. Every `agent/task` and
`agent/report` of an attempt carries its index, and a strategy of several attempts records one
`attempt/result` with the attempt it kept, the agent that ran it, and why
([run log](../structure/run-log.md#kinds)).

| Strategy | Mode     | What it does                                                                                       |
| -------- | -------- | -------------------------------------------------------------------------------------------------- |
| single   | any      | Runs the step once; the default                                                                    |
| `retry`  | edit     | Runs the step again while it fails, `retry: N` more times at most; the last attempt is the record  |
| `bestOf` | edit     | Runs `bestOf: N` attempts one after another, each in its own worktree, and keeps one in code       |
| `panel`  | judgment | Several agents review; the findings are merged and refuted by the members that did not report them |
| `climb`  | edit     | Runs up to `climb: N` rounds, each from the last kept one, and stops at the first round that fails |

Build and Improve apply `retry`, `bestOf`, and `climb` to their edit steps; a `panel` configured for an edit
kind leaves the step at one attempt. Review applies the `panel` of the `review` kind, else of the
`refute` kind, of the [pull request's work type](classification.md#pull-requests).

## Choosing an attempt

- **Each attempt in its own tree.** Under a strategy, every attempt works in a fresh worktree of the
  base holding the work so far (earlier steps' kept edits included), and may run on its own agent.
  The kept attempt's tree becomes the work's worktree before the next step runs.
- **Judged by the step's gate.** Each attempt passes or fails by the step's own checks and required
  evidence.
- **Measured when it matters.** Once every attempt has run, the passing ones are measured in their
  own worktrees, and only when two or more passed, since a lone passing attempt is kept anyway and
  measuring costs a full quality check. Two numbers: the product lines changed (test files left
  out), and the new signals, the fingerprints the stage's own checks find in the attempt's tree that
  they do not find in the work's worktree, which is measured once per step.
- **Installed dependencies, for measuring only.** Nothing is installed in a fresh worktree, so
  the stage's own checks get the checkout's: each new-signal probe (of an attempt's tree and of
  the work's) and Improve's re-check of a fix's signals. For that run alone, each ignored
  `node_modules` of the checkout becomes a directory of links into it, removed as soon as the
  check ends. Nothing else runs with the links present: not an agent, and not the repository's
  tests (test probes and test re-runs), whose code an agent may have written, so neither can write
  through them into the checkout. A link the checkout holds (a workspace package) is copied as it
  is, so it resolves inside the worktree, and the directory stays ignored, so it is never
  committed. A worktree that already has one is left alone.
- **Missing is not zero.** A check can still fail in an attempt's worktree (the checkout has no
  install, or the check needs more than `node_modules`). A measurement that fails is missing:
  `attempt/result` leaves `newSignals` out, and the evidence says the signals were not measured.
- **Selection order.** The kept attempt is the first by: a passing gate, then the fewest new
  signals, with a missing count after every measured one, then the smallest product diff, then the
  earliest. A retry keeps its last attempt.

## Climbing

A climb hill-climbs one edit step: every round works in a fresh worktree holding the work as the
last kept round left it, and a passing round becomes the work's before the next one starts, so
rounds build on each other. The step's gate is what "better" means: for the `perf` recipe, faster
than the round before beyond the noise. The climb stops at the first round that fails (its gain is
under the threshold), at `N` rounds, or when the budget has no room for another round as costly as
the costliest so far. The last passing round is the step's record and `attempt/result` names it as
`chosen`; with none, the failing first round is, and nothing is kept. Improve's `perf-improve`
work always climbs: `recipes.perf-improve.attempts.fix-signals: { climb: N }` sets the rounds
(3 when unset), and another strategy there is ignored, since a round's baseline is the round
before.

## Panels

Review and refutation are judgment calls, not recipe steps, so a panel is a way of reviewing that
Review chooses from the pull request's settings. Members whose runner is not available are left
out; with fewer than two, the review runs with one reviewer and one refuter.

1. Each member reviews the pull request.
2. The findings are merged by fingerprint (path and normalized title); two or more members
   reporting a finding count as one confirmation.
3. Each finding is refuted by the members that did not report it, one round per member.
4. The panel keeps a finding only when every member that answered confirms it; a unanimous
   refutation drops it, and a split makes it `disputed`. A disputed finding is a `review/disputed`
   finding whose default effect is `decide` when high, so disagreement asks a person instead of
   blocking ([verdicts](../interfaces/verdicts.md)).

Why a finding needs this agreement is the [evidence rule](../stages/verify/model.md#evidence-rules).

## Budgets

Every attempt's calls are recorded as they end and count against the
[daily budgets](../structure/llm.md#budgets) like any other call. One work also has its own budget,
`recipes.<workType>.budget` ([configuration](configuration.md)), which every call of every step and
attempt counts against:

| Where           | What the work's budget does                                                                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Each call       | Its cost cap is at most what is left of the work's budget                                                                                                                   |
| A step          | A step that starts with the budget spent fails without a call                                                                                                               |
| Another attempt | Runs only if one as costly as the costliest so far fits today's budgets and the work's; else the remaining attempts are skipped, and `attempt/result` says how many and why |
| A panel         | Each extra review and each refutation round after the first asks the same, counting what it spent                                                                           |
| A single review | Its review call always runs; it refutes at most `calls - 1` findings, and the others stay unverified, so they do not count                                                  |
