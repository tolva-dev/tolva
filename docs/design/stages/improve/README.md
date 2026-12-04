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

A candidate is one work of type `signal-fix`, chosen by Improve rather than
[classified](../../work/classification.md); the `improve-rule` rule gives the same type to an
Improve pull request when Verify classifies it.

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

### Behavior guard

A change is not Improve, and is filed as a Build idea instead, when it:

- changes the expectation of an existing test,
- changes an exported API or CLI interface,
- changes user-visible output or configuration defaults.

The differential checks declared on the base branch run on base and the fixed head before the pull
request opens, by default for refactoring rules (`complexity`, `duplicates`, `metrics`); a changed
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

## Documents

- [catalog.md](catalog.md): modules tolva ships or plans, by concern.
