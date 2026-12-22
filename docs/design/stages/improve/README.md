# Improve

Improve makes behavior-preserving changes that a rule asked for. It never picks work by reading
the code and judging what looks valuable; it works off signals that [modules](../../interfaces/modules.md)
emit. What Improve can do grows by adding modules and recipes, not by changing the stage.

```
modules ──► signals ──► select ──► fix ──► checks ──► guard ──► pull request ──► Verify ──► Land
(detect)    (ignore,    (WIP,      (deterministic  (re-run   (differential
            group)      budgets,   or improve-fix)  the rule) checks)
                        cool-down)
```

## Trigger

`stage:improve` runs from the daemon's `improve` loop, or by hand. Each run checks the default
branch with every enabled module in a worktree, drops the rules and fingerprints listed in
`improve.ignore`, and groups each rule's signals into one candidate: its deterministically fixable
signals when it has any, else the most valuable `fixable: agent` signals, up to the rule's
`agentFix.batch` (default 5), when the rule has a brief. Without an agent on the PATH, rules with
only agent signals are skipped. One run opens at most one pull request.

## Work it runs

A candidate is one work typed by the [classification rules](../../work/classification.md) on its
origin (`improve`) and rule: `perf-improve` for a `bench` rule ([performance](#performance)),
`signal-fix` for every other. The same rules give the same type to an Improve pull request when
Verify classifies it.

| Fixer         | What runs                                                                                                                                                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deterministic | The rule's own fix (edits, or an ecosystem command such as a dedupe), with no model call                                                                                                                 |
| Agent         | The `improve-fix` [recipe](../../work/recipes.md#built-in-recipes): one `fix-signals` edit with the findings and the rule's brief attached as data, and the `signal-fix` guidance as its work-type layer |

The agent fix follows the work type's [configuration](../../work/configuration.md):
`recipes.signal-fix.agents.fix-signals` picks the agent, `recipes.signal-fix.attempts.fix-signals`
runs it as a retry or best of N ([attempts](../../work/attempts.md)), and `recipes.signal-fix.budget`
bounds every attempt together. A `partial` reply, or a `done` one the checks fail, is asked again
in the same session with the findings that are left while rounds remain; a `blocked` or `declined`
agent stops the run and [cools its signals down](#declined-candidates).

### Agent fix policy

A rule shapes its agent fix with `agentFix` ([agent briefs](../../interfaces/modules.md#agent-briefs)):

| Field       | Effect                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------ |
| `batch`     | How many signals one pull request takes, most valuable first; 5 when omitted               |
| `changes`   | `tests`: the fix may change test files only, and any other change refuses it               |
| `improved`  | Whether a signal still present after the fix counts as resolved because its value improved |
| `remeasure` | The CI artifact the signals come from, re-measured in the fix worktree                     |

A rule whose signals come from a CI artifact (such as coverage) cannot be re-detected from the
worktree alone, so it is agent-fixed only with `remeasure`. Its signals come from the base head's
artifact, and the re-check runs the ecosystem's coverage command in the worktree in place of
`revise.test`. Without such a command, a test-only change is accepted on `revise.test` and the body
says the artifact was not re-measured.

### Performance

The `bench` module's rules make performance an Improve candidate for a repository that publishes
the `tolva-bench` CI artifact and declares how to benchmark on the base branch:

```yaml
# .tolva/config.yml on the default branch
revise:
  test: pnpm test
  bench: node scripts/bench-engine.ts # prints a tolva-bench file
  profile: scripts/profile-engine.sh timings # optional: its output is attached as data
modules:
  bench:
    threshold: 10 # percent a benchmark must move to count
    noise: 2 # standard deviations of the difference
    targets: { engine/metrics: 700 } # bench/slow: the value each benchmark should reach
recipes:
  perf-improve:
    attempts:
      fix-signals: { climb: 3 } # rounds, 3 when unset
```

| Rule               | Signal                                                                         |
| ------------------ | ------------------------------------------------------------------------------ |
| `bench/regression` | A benchmark worse than the base measured beside it, beyond threshold and noise |
| `bench/slow`       | A benchmark worse than its `modules.bench.targets` value                       |

Both are `fixable: agent`, one benchmark per pull request, with a brief and `agentFix.remeasure:
tolva-bench`; without `revise.bench` Improve cannot measure a change, so their signals are never
candidates. Ordered like every candidate (pressure, aspect weight, then hotspots), a bench
candidate runs the [`perf` recipe](../../work/recipes.md#built-in-recipes), a hill-climb in which
every judgment is a bench number and none is the model's:

1. **Profile.** `revise.bench` runs in a worktree of the base; the numbers, and `revise.profile`'s
   output when set, are attached to the task as data.
2. **Climb.** Each round is one `fix-signals` edit in a fresh worktree holding the rounds kept so
   far, with the numbers to beat. Its checks: no test file changed, the tests pass, the bench
   command runs, no benchmark is slower than before the round and a benchmark the signals name is
   faster, both beyond the module's threshold and noise. A passing round is kept and becomes the
   next round's baseline; the first round that gains nothing beyond the noise ends the climb, as
   do the round limit and the work's budget.
3. **Gates.** `differential` runs the unchanged tests on the base and the head, and `bench`
   benchmarks both on the same machine: something faster, nothing slower.
4. **Proposal.** The behavior guard runs the differential checks, which the defaults select for
   `bench` rules as for refactorings, so golden outputs must stay identical. The body carries the
   before and after table with each side's samples, which the `recipe/result` records too.

The only judgment task is `rank`: with `scheduler.rank.improve` on, the candidates tied on pressure
at the top (up to `scheduler.rank.max`) are reordered by a recorded `rank` result, asked for once
per input ([bounded judgment](../../structure/scheduler.md#bounded-judgment)); without it, or on any
failure, Improve's own order stands.

## Gates

| Gate           | Rule                                                                                                                                                             |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WIP limit      | No new pull request while the open `tolva/improve/*` pull requests reach `improve.wip` (default 2)                                                               |
| Module budgets | One module holds at most `improve.budgets.<module>` (default 1) of them, so a noisy module cannot starve the others                                              |
| Cool-down      | A rule whose pull request was closed unmerged within `improve.cooldownDays` (default 30) is skipped, and so are signals its fix agent declined or was blocked on |
| Fix checks     | The fix changed something; a deterministic fix touched no test file; an agent fix weakened no test and stayed in what the rule allows                            |
| Rule re-run    | `tolva check` runs again (or the artifact is re-measured): at least one signal must be gone or improved; after an agent fix, the tests (`revise.test`) pass too  |
| Behavior guard | The [differential checks](../verify/runtime.md#improves-behavior-guard) the base branch selects for the rule run on base and head                                |

Rules with an open improvement branch are skipped too. Candidates are ordered by indicator pressure
(the indicator's status, breach, near, dip, then ok, then the aspect's
[weight](../../model/quality.md)), then signal severity, then deterministic fixers before agents,
then the number of signals. Improve buys the dip before anyone has to be asked.

### Declined candidates

A fix agent that replies `declined` (the findings are wrong: false positives, a style preference)
or `blocked` opens no pull request. Improve records an `improve/declined` event in the
[run log](../../structure/run-log.md) at the commit the fix started from: the rule, the
fingerprints it was given, the outcome, the agent's reason, and the fingerprints it asked to
`suppress`. For `improve.cooldownDays`, those fingerprints are dropped before signals are grouped,
like `improve.ignore` entries, so the next pass picks the rule's next batch or another rule instead
of asking about the same signals again. The cool-down reads the run log, so it lasts across passes
of the daemon; a plain CLI run without one sees only its own events.

A `declined` candidate also feeds [`stage:learn`](../../interfaces/cli/stage.md#stagelearn), which
proposes ignore entries for its fingerprints (those the agent asked to suppress, else all of them)
with the agent's reason, in the same pull request as the lessons of closed improvements. Nothing is
ignored until the owner merges it; a blocked candidate only cools down.

### Pull requests with no effect

An Improve pull request that leaves its rule's indicator unchanged or worse, or every signal it
claims on the head, has no value: `tolva/verify` [rejects](../../interfaces/verdicts.md#reject) it
instead of asking the owner, and [Land closes it](../land.md#rejected-changes) with a comment giving
the indicator before and after. Land records the same `improve/declined` event, with outcome
`rejected`, the pull request, and Verify's reason, so the candidate cools down like a declined one
and `stage:learn` says why in its lesson for the closed improvement. When another check failed as
well (the change did not build or its tests failed), Revise gets one try at it first.

### Oversized and undecided pull requests

Land [settles](../land.md#owned-decisions) an Improve pull request that waits for a decision
instead of leaving it to the owner. One over the [diff budget](../../interfaces/verdicts.md) is
closed with outcome `oversized`: the fix was sound but too large to review as one change. Improve
splits it rather than cooling it down: while the newest `improve/declined` event of the rule within
`improve.cooldownDays` is `oversized` with more than one fingerprint, the closed pull request does
not hold the rule's branch back, its fingerprints are not dropped, and the rule's candidate takes at
most half as many signals (the first ones, in the order they are grouped). A split that is still
over the budget is halved again; one signal over the budget cannot be split and cools down like any
other close. `stage:learn` learns nothing from a split close.

A decision nobody answered within `owned.decideAfter`, or one the recorded judge found unjustified,
is closed with outcome `undecided` or `unjustified`: its signals cool down, and `stage:learn` gives
the reason in its lesson.

### Behavior guard

A change is not Improve, and is filed as a Build idea instead, when it:

- changes the expectation of an existing test,
- changes an exported API or CLI interface,
- changes user-visible output or configuration defaults.

The differential checks declared on the base branch run on base and the fixed head before the pull
request opens, by default for refactoring rules (`complexity`, `duplicates`, `metrics`) and `bench`; a changed
output refuses the fix. Verify runs them again on the pull request.

## Output

One pull request per candidate on the branch `tolva/improve/<rule>`, titled as a conventional
commit. Its body has the indicator before and after, every fixed signal with its fingerprint, how
it was made and checked, the measurement and behavior guard notes, and the agent's notes. When the
recipe proved more than one passing edit (several attempts), the body carries its
[evidence block](../../work/evidence.md), which Verify's report repeats. An agent fix that opens no
pull request still records its recipe result on the repository. Closing the pull request unmerged
suppresses the rule for the cool-down; a declined or blocked agent suppresses its signals.

## Boundaries

- **Improve never changes behavior.** A fix that fails the guard is refused, not weakened.
- **Signals, not opinions.** Improve fixes only what a rule found; tests come before refactoring,
  since uncovered code yields a test signal, never a refactoring signal.
- **Enable modules in order of how mechanical their verification is:** hygiene and conformance
  first, then tests, security, and licenses, then metrics and refactoring, then performance.
- **Benchmarks judge performance.** A perf change is kept on bench numbers measured on one machine,
  base against head, never on an agent's claim that it is faster.

## Documents

- [catalog.md](catalog.md): modules tolva ships or plans, by concern.
