# Verdicts

Every check in tolva reports what it found; whether that should stop a pull request is a separate
question, answered once, by policy. The same mechanism decides `tolva/verify`, `tolva/review`, and
what Land does next, so a finding means the same thing wherever it comes from.

```
checks ──► findings ──► effect(finding, policy, origin) ──► verdict
 CI, features,   normalized      reject | block | decide |       pass | needs-decision | fail |
                                 inform                          reject
 indicators,     observations    first matching rule wins,       (pending while checks run)
 signals,                        then trade-off offsets,
                                 then overrides for this head
 transition,
 coverage,
 review, ...
```

## Finding

A finding is one observation, normalized so every check speaks the same language.

| Field         | Example                            | Notes                                                          |
| ------------- | ---------------------------------- | -------------------------------------------------------------- |
| `check`       | `indicators`                       | Which check produced it                                        |
| `kind`        | `indicators/breach`                | What it is; effect rules match on it                           |
| `severity`    | `high`                             | `low`, `medium`, `high`, set by the check                      |
| `subject`     | `security/vulnerable-dependencies` | The indicator, rule, file, claim, or CI check it is about      |
| `message`     | `breached: 3 → 5, tolerance 0`     | One line for people                                            |
| `evidence`    | `{ path, line }` or a URL          | Where to look; a model finding without it cannot block (below) |
| `fingerprint` | `9f2c…`                            | Stable across heads, so overrides and reports can refer to it  |

Checks only produce findings; none of them decides pass or fail.

### Kinds

| Check        | Kind                           | When                                                                                                                                                                               | Default effect                                                                    |
| ------------ | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `ci`         | `ci/failed`                    | A CI check failed on the head                                                                                                                                                      | `block`                                                                           |
| `features`   | `features/claim-broken`        | A claim case of an `invariant` feature fails on the head                                                                                                                           | `block`                                                                           |
| `features`   | `features/claim-progress`      | A claim case of a `goal` feature changed between base, head                                                                                                                        | `inform`                                                                          |
| `features`   | `features/evidence-lost`       | Tests backing an `invariant` feature were removed                                                                                                                                  | `block`                                                                           |
| `features`   | `features/change-needs-owner`  | A change not by a person adds, removes, or edits a feature                                                                                                                         | `decide`                                                                          |
| `features`   | `features/change`              | A person changes a feature                                                                                                                                                         | `inform`                                                                          |
| `runtime`    | `runtime/smoke-failed`         | A smoke check fails on the head                                                                                                                                                    | `block` if it passed on the base (`high`), else `inform`                          |
| `runtime`    | `runtime/behavior-changed`     | A differential check's output differs between base and head                                                                                                                        | `decide` for `improve` and `dependency`, else `inform`                            |
| `indicators` | `indicators/breach`            | The change takes an indicator past its tolerance or trend                                                                                                                          | `block`                                                                           |
| `indicators` | `indicators/drawdown`          | A dip within tolerance                                                                                                                                                             | `inform`                                                                          |
| `signals`    | `signals/new`                  | A signal the base did not have                                                                                                                                                     | `inform`                                                                          |
| `coverage`   | `coverage/patch-below`         | Patch coverage under `verify.patchCoverage`                                                                                                                                        | `block`                                                                           |
| `transition` | `transition/over-budget`       | Product code changed exceeds the budget for its origin                                                                                                                             | `decide`                                                                          |
| `transition` | `transition/tests-reduced`     | Assertions removed or tests skipped                                                                                                                                                | `inform`                                                                          |
| `transition` | `transition/ignores-added`     | A tool's ignore file gains or widens an ignore                                                                                                                                     | `decide`                                                                          |
| `tradeoff`   | `tradeoff/requirement-unmet`   | The change misses a `notWorse` [requirement](../stages/verify/tradeoff.md#requirements-per-work-type) of its work type                                                             | `decide`                                                                          |
| `tradeoff`   | `tradeoff/no-effect`           | The change misses an `improves` requirement (its indicator unchanged or worse), or every signal an Improve marker claims is still on the head                                      | `reject` for `improve`, else `decide`                                             |
| `tradeoff`   | `tradeoff/untested-capability` | The change adds CLI commands, flags, or HTTP routes without adding any behavior test ([gains](../stages/verify/tradeoff.md#gains))                                                 | `inform`                                                                          |
| `release`    | `release/approval`             | Every [release candidate](../stages/release.md#strict-verification): the owner approves its version                                                                                | `decide`                                                                          |
| `release`    | `release/pack-failed`          | The candidate's built package did not pack, install, or load                                                                                                                       | `block`                                                                           |
| `release`    | `release/tag-missing`          | The candidate's last release tag could not be resolved, so it was compared with the merge base                                                                                     | `decide`                                                                          |
| `api`        | `api/breaking-change`          | An export of the public API was removed or renamed (a dropped named re-export too), is no longer exported, or its signature breaks callers ([API](../stages/verify/static.md#api)) | `decide`; `block` on a release candidate without a breaking version bump (`high`) |
| `api`        | `api/internal-change`          | A breaking change to an export outside the public API                                                                                                                              | `inform`                                                                          |
| `api`        | `api/added`                    | A file exports new functions or methods                                                                                                                                            | `inform`                                                                          |
| `bench`      | `bench/regression`             | A benchmark of `tolva-bench` is worse than its base beyond the threshold and the noise                                                                                             | `decide`                                                                          |
| `review`     | `review/finding`               | A confirmed model or external review finding                                                                                                                                       | by severity: `high` → `decide`, else `inform`                                     |
| `review`     | `review/disputed`              | A finding a review panel split on ([attempts](../work/attempts.md))                                                                                                                | by severity: `high` → `decide`, else `inform`                                     |
| `review`     | `review/unavailable`           | The reviewer failed, was rate limited, blocked, or declined                                                                                                                        | `decide`                                                                          |

The diff budget bounds how much product code a person has to review in a change tolva or a Build
agent made: 300 changed lines for `improve`, 1,000 for `build`, and no limit for people and
dependency updates. Tests, documentation (`docs/`, Markdown and similar, `linguist-documentation`),
lockfiles, and files the base branch's `.gitattributes` marks `linguist-generated` do not count; the
finding says how many lines it left out. A repository sets its own limits, `null` removing one:

```yaml
verify:
  budget: { improve: 500, human: 2000 }
```

New signals are `inform` because the indicator they feed already carries the tolerance the purpose
set; blocking on each one would turn every tolerance into zero.

## Effect

| Effect   | Means                                               |
| -------- | --------------------------------------------------- |
| `reject` | tolva's own change does not do what it claims       |
| `block`  | The pull request cannot land as it is               |
| `decide` | A person has to say yes or no; tolva will not guess |
| `inform` | Shown in the report; does not change the verdict    |

The effect of a finding comes from the first matching rule, then the defaults above:

```yaml
# .tolva/config.yml on the default branch
verdicts:
  - match: { kind: signals/new, severity: high } # new high-severity signals need a yes
    effect: decide
  - match: { kind: review/finding, origin: [improve, build], severity: [medium, high] }
    effect: block # tolva's own changes are held to their reviews
  - match: { kind: transition/over-budget, origin: dependency }
    effect: inform
```

A rule matches on `check`, `kind`, `severity`, `subject`, `origin` (human, dependency, improve,
build; a fork pull request is never `improve` or `build`, whatever its branch is named:
[change](../overview/concepts.md#change)), and `area` (path groups from `areas:`). Rules come from the default branch, never from the
pull request ([reconcile](../structure/reconcile.md#snapshot)). A model finding (from a review) with no evidence
is at most `decide`: a person can weigh an unexplained claim, but it cannot fail a change on its own.
A claim an agent [judged](../stages/verify/runtime.md#judged-cases) broken is a model finding whose
evidence is its cases file: the declared case reproduces it, so it keeps its effect.

## Offsets

After the rules (and the evidence cap), the [trade-off](../stages/verify/tradeoff.md) may lower a
finding: an offsetting rule in the base branch's `verify.tradeoff.offsets` that the change meets
gives each finding of its kinds the rule's `effect`, or one step lower without one. An offset
matches like an effect rule, never raises an effect, and records why in the finding's `because`
(`decide → inform by trade-off offset 1: \`complexity/cyclomatic-total\` improved by 2× its scale (min 1)`),
which the report shows. CI failures, features, runtime checks, reviews, coverage, security, the exported API, and
whatever `verify.tradeoff.never` lists are never offset. Overrides apply after offsets.

## Verdict

| Verdict          | When                                            | Status posted                            |
| ---------------- | ----------------------------------------------- | ---------------------------------------- |
| `reject`         | At least one `reject` finding                   | `failure`, "reject: why"                 |
| `fail`           | At least one `block` finding                    | `failure`                                |
| `needs-decision` | No `block`, at least one `decide`               | `pending`, "needs a decision: kind: why" |
| `pending`        | A check is still running and nothing blocks yet | `pending`                                |
| `pass`           | Only `inform` findings, or none                 | `success`                                |

`needs-decision` is not a failure: Land waits on it, and the report puts the question first
([report](../stages/verify/report.md)). Its status title names each deciding finding's kind and
message (`tolva: needs a decision: transition/over-budget: 491 changed lines exceed the budget of
300`), so Land can tell what is asked without the report.

### Owned decisions

For tolva's own change (origin `improve` or `build`) the owner is not asked to decide forever: Land
settles it by the base branch's [`owned` policy](../stages/land.md#owned-decisions). A decision
asked on an older base is verified again on the current one, so a later policy (such as reject)
applies; an Improve change over the diff budget is closed and proposed again in smaller parts; one
the recorded `judge-tradeoff` answer found unjustified is closed when `owned.judge` is on; and a
decision still open after `owned.decideAfter` (24 hours by default) is closed with the reason,
recorded for Learn, and cooled down. Nothing here accepts a change: only a person's
`/tolva accept` turns a decision into a merge. A person's pull request and a dependency update are
unchanged.

### Reject

A signal-fix that leaves its target indicator unchanged or worse, or leaves every signal it claims
to fix on the head, has no value when tolva made it: it is not a judgment call for the owner. Its
`tradeoff/no-effect` finding is `reject` for origin `improve`, and any `reject` finding makes the
verdict `reject`, over any `block`. `tolva/verify` posts it as `failure` titled
`tolva: reject: <why>`, where why is each rejecting indicator before and after
(`` `coverage/lines` before 99.2 %, after 99.2 % ``) or the finding's message.
[Land](../stages/land.md#rejected-changes) closes the pull request with that reason, records the
outcome, and Improve cools its signals down. Revise gets one try first only when another check
failed too, as when the change did not build; a change that built and had no effect is closed at
once. Offsets never lower a `reject`, and a model finding without evidence is at most `decide`, as
for `block`. A person can still `/tolva accept` the head before Land closes it. For a person's
pull request (and `build`) the same finding stays `decide`, and Land never closes a person's pull
request, whatever its status says.

## Overrides

Overrides are the `verdict` topic of [decisions](decisions.md): a person with write access answers
for one head:

- `/tolva accept` in a pull request comment turns every `block` and `decide` finding on the current
  head into `inform`, so the verdict passes.
- `/tolva accept <fingerprint>` does the same for one finding.
- `/tolva reject` turns a passing head into `fail` with the comment as its reason.

An override is bound to the head SHA it was given on; a new push clears it. tolva counts a comment
as given on the current head when it was written after the head commit's committer date, the
earliest time that head could have been pushed. Comments tolva wrote itself never count, and the
verify report lists each blocking or deciding finding with its fingerprint. tolva records who, when,
which findings, and the reason in the run log. Overrides are the main input for tuning these rules
and for trust levels ([learning](../model/learning.md)).

## Where it applies

| Consumer        | Findings from                                                | Uses the verdict to                                                                                                                |
| --------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `stage:verify`  | CI, features, indicators, signals, coverage, transition, API | Post `tolva/verify` and the report                                                                                                 |
| `stage:review`  | Model and external reviewers                                 | Post `tolva/review` and the review                                                                                                 |
| `stage:land`    | Both statuses and their findings                             | Merge on `pass`, wait on `needs-decision` (settle tolva's own by policy), escalate on `fail`, close tolva's own change on `reject` |
| `quality:check` | Signals and indicators                                       | `--fail-on` as a shortcut for effect rules                                                                                         |

Plugins add checks that emit findings with their own kinds; the defaults for a new kind are
`inform` until a rule says otherwise.
