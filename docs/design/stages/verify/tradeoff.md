# Trade-off

Each Verify check judges one indicator alone: the diff budget counts lines, a breach compares one
value with its tolerance. A change that adds lines but removes duplication and lowers complexity
would be judged only by its size. The trade-off judges the change as a whole: every delta side by
side, one net score, and offsetting rules in policy that may lower a finding when the trade-off
justifies it, and requirements per work type that raise a finding when the change misses them. It
is deterministic: no model computes, weighs, or overrides the numbers.

```
indicators base → head ──► delta (size-like: beyond growth) / scale × weight ──► net ──► class
entry points, tests, claims base → head ──► gains ──► growth an untyped change may have
                                                        │
offsetting rules (base branch) ─────────────────────────┴──► lower a finding's effect, shown
requirements of the work type (base branch) ─────────────────► raise `tradeoff/requirement-unmet`
neutral, and a trade-off finding still open ────────────────► `tradeoff` decision for the owner
                                                              └─► intent check (optional), evidence
```

## Deltas

For every indicator measured on the head, including [informational](../../model/quality.md)
ones such as `metrics/code-lines`, `complexity/cyclomatic-total`, `complexity/cyclomatic-max`,
`complexity/cognitive-total`, `metrics/files`, and the coupling and API surface of the import graph
(`graph/cycles`, `graph/max-fan-out`, `graph/avg-instability`, `api/exported-count`) and its
classes (`classes/count`, `classes/wmc-max`, `classes/lcom4-max`, `classes/dit-max`), and the
smell counts of the engine (`smells/empty-catch`, `smells/magic-numbers`, `security/dynamic-eval`,
`tests/no-assertion`, `tests/skipped`, ...): the base value, the head value, and the delta.
An indicator the base did not measure has no delta and no score.

Where the [metrics engine](../../structure/metrics-engine.md) measured both revisions, an indicator
summed over functions (`complexity/cyclomatic-total`, `complexity/cognitive-total`, and each
smell count) also carries its breakdown per function, keyed `path#name` (a test count per test case,
keyed `path#test name`). The trade-off shows the five functions whose share
changed most under the table (`src/parse.ts#parse 12 → 18 (+6)`), so a reader sees where a total
moved. The breakdown is shown and recorded, never scored: the indicator's own delta already is. A
rule gives it through its metric's `parts` ([modules](../../interfaces/modules.md)).

Beside them, the values of the change itself, shown but never scored, since each already raises its
own finding, which is what an offsetting rule weighs:

| Value                   | Means                                                             |
| ----------------------- | ----------------------------------------------------------------- |
| `change/product-lines`  | Product code lines changed, against the origin's diff budget      |
| `change/patch-coverage` | Patch coverage of the added lines, against `verify.patchCoverage` |
| `api/breaking-changes`  | Breaking changes to the public API ([API](static.md#api))         |

## Gains

The deltas weigh what a change costs; most repositories declare no features, so what it adds is
measured from the change itself ([#483](https://github.com/tolva-dev/tolva/issues/483)). Where an
active module reads the [metrics engine](../../structure/metrics-engine.md#behavior), Verify reads
the entry points and test names of the base and the head with `tolva-metrics behavior` and compares
them by kind and name over the whole tree, so a route or test that moved files is neither added nor
removed:

| Gain      | Is                                                                                                                    |
| --------- | --------------------------------------------------------------------------------------------------------------------- |
| `command` | A CLI command: commander, yargs, click, typer, argparse subparsers, cobra, clap (derive and builder)                  |
| `flag`    | A CLI flag of the same libraries, and Go's `flag` and `pflag`                                                         |
| `route`   | An HTTP route, `METHOD /path`: express, fastify, hono, koa, FastAPI, Flask, net/http, chi, gin, echo, axum, actix-web |
| `test`    | A behavior test: `it`/`test` (under `describe`), pytest's `test_*`, Go's `func Test*`, Rust's `#[test]`               |
| `claim`   | A [feature](../../model/features.md) promoted from `goal` to `invariant`                                              |

The report shows them beside the deltas, per kind (`commands +1, flags +4 −1, behavior tests +6`),
then each added one at the head (`file:line`) and each removed one where the base had it. Files
either revision could not parse are left out, and where the engine is missing or fails the report
says the gains were not measured. Gains are not scored into the net: they decide how far an untyped
pull request's [size-like indicators](#size-like-indicators) may grow, and the run log records
their counts in `tradeoff/result`.

Entry points added without any behavior test added are a capability nothing checks, not a gain:
they raise one `tradeoff/untested-capability` finding ([verdicts](../../interfaces/verdicts.md#kinds)),
`inform` by default, listing the first three with their places. Its fingerprint is its kind.

## Net score

Each delta is normalized by its indicator's **scale**, the change worth one point, signed so that
better is positive, capped at ±3 points, and weighted by its aspect's weight in the **base branch's**
purpose ([purpose](../../model/purpose.md)):

| Scale of                | Is                                                                          |
| ----------------------- | --------------------------------------------------------------------------- |
| Any indicator           | `verify.tradeoff.scales.<indicator id>` when set                            |
| A judged indicator      | Its tolerance, at least 1                                                   |
| An informational metric | Its unit's default: 100 `lines`, 5 `files`, 10 `cyclomatic`, 10 `cognitive` |
| Any other informational | 5% of its base value, at least 1                                            |

| Weight     | Factor |
| ---------- | ------ |
| `critical` | 3      |
| `high`     | 2      |
| `normal`   | 1      |
| `low`      | 0.5    |

The net score is the sum. It is `improved` at `+band` or above, `worse` at `-band` or below, and
`neutral` in between; the band is `verify.tradeoff.neutral`, 0.5 by default. Adding 130 lines of code
(−1.3) while lowering total cyclomatic complexity by 20 (+2) nets +0.7: improved.

## Size-like indicators

Some raw values grow with the code base itself: a feature that adds 2,500 lines adds lines, files,
complexity, and exported functions, and scoring each by its delta would call any sizable feature
worse for its size alone. Growth is the point of work that adds capability, so for it these
indicators are scored per unit of change: by how far each moved beyond growing at the base's
density of lines of code.

```
growth   = head ÷ base of metrics/code-lines
expected = base × growth                  # the head at the base's density
scored   = head − expected                # in place of head − base
```

The scored move is normalized, capped, and weighted like any delta. Lines of code score nothing by
construction; the size of the change itself is `change/product-lines`, weighed by its own finding.
Complexity per added line above the base's density, more smells per kLOC, or more duplicated lines
than the base's ratio still score as worse; growing at the base's density nets 0.

| Size-like (`kind: size`)                                                         | Why                                    |
| -------------------------------------------------------------------------------- | -------------------------------------- |
| `metrics/code-lines`, `metrics/files`, `metrics/churn-files`                     | Grow with every added file and line    |
| `complexity/cyclomatic-total`, `complexity/cognitive-total`                      | Sums over functions: more code, more   |
| `metrics/halstead-volume-total`, `classes/count`                                 | Sums over the code                     |
| `api/exported-count`                                                             | A new capability exports new functions |
| `duplicates/lines`                                                               | Its share is `duplicates/ratio`        |
| Maintainability smell counts (`smells/magic-numbers`, `smells/flag-params`, ...) | Judged per kLOC                        |

Not size-like: maxima and averages (`complexity/cyclomatic-max`, `metrics/function-length-p90`,
`graph/max-fan-out`, `metrics/maintainability-avg`), which already judge the code per function;
ratios (`duplicates/ratio`, `coverage/lines`); `graph/cycles`, since a feature needs no new cycle;
reliability and security smell counts (`smells/empty-catch`, `security/dynamic-eval`), a risk
wherever they land; test smells, since tests are not in the lines of code; and `deps/direct` and
`deps/transitive`, since a dependency is a decision, not a function of lines written. A module marks
its own metrics with `kind: 'size'` ([modules](../../interfaces/modules.md#measurements)).

Which pull requests are scored this way is the base branch's policy:

```yaml
verify:
  tradeoff:
    normalize:
      workTypes: [feature-slice] # the default
      origins: [human, build] # untyped pull requests of these origins; the default
      linesPerGain: 50 # lines each measured gain explains for an untyped pull request; the default
      indicators: [complexity/cyclomatic-total, metrics/files] # ids or groups; `kind: size` by default
```

A pull request is scored against its growth when its [work type](../../work/classification.md#pull-requests)
is one of `workTypes`, or it has no work type and its origin is one of `origins`: a Build pull
request (`feature-slice` unless its planned issue says otherwise) and a person's pull request no
label, answer, or `classify-work` typed. A typed one grows by its whole growth, since its work type
says it adds capability. An untyped one grows only as far as its measured [gains](#gains) explain:
each entry point, behavior test, and claim it adds explains `linesPerGain` lines of code, up to the
lines it added, and the size-like indicators are scored against that growth.

```
explained = min(head − base, gains × linesPerGain)     # of metrics/code-lines
growth    = (base + explained) ÷ base
```

An untyped pull request adding 400 lines with one command and three behavior tests explains 200 of
them: its size-like indicators may grow by 200 lines' worth at the base's density, and the rest
scores as it is. Without a gain it keeps its absolute deltas; when the gains were not measured (no
engine), it is still taken to add capability, as before gains were measured, and the report says
so. A `refactor`, `signal-fix`, `bug-fix`, or
`dependency-update` keeps absolute deltas, so a refactor that shrinks the code still earns it, and a
`refactor` requirement still holds a complexity total to its delta. `workTypes: []` and
`origins: []` turn it off; `indicators: []` too. When either revision did not measure
`metrics/code-lines`, or the base has none, every delta is absolute and the report says why.

Offsetting rules and requirements read the scored view, the one the net sums. The report shows both:
each size-like row gives its delta, its move beyond growth, its score, and the score its absolute
delta would have had, and a line under the table gives the growth and the net with absolute deltas.

## Offsetting rules

Rules in the base branch's `.tolva/config.yml`, never the pull request's, may lower the effect of a
finding when the trade-off justifies it:

```yaml
verify:
  tradeoff:
    neutral: 0.5
    scales: { metrics/code-lines: 200 }
    offsets:
      # over budget is information when complexity or duplication improved by a scale or more
      - finding: transition/over-budget
        when: { improved: [complexity/cyclomatic-total, duplicates/block], min: 1 }
        effect: inform
      # a refactor may grow while the net improves; it still needs a yes, not a block
      - finding: indicators/breach
        when: { net: improved }
        workType: refactor
        effect: decide
    never: [complexity/cyclomatic-max]
```

A rule applies when all of these hold:

- the pull request's [work type](../../work/classification.md#pull-requests) is one of `workType`,
  when set;
- the net is not `worse`, and is `improved` when `when.net: improved`;
- one indicator of `when.improved`, when set, improved by `when.min` (default 1) of its scale;
- no indicator named by `never` got worse.

An applied rule lowers each finding of the kinds in `finding` to `effect`, or one step (`block` to
`decide`, `decide` to `inform`) without it, through the same [verdict](../../interfaces/verdicts.md#offsets)
pipeline as effect rules. It never raises an effect, and a finding it lowered says so in its
`because` and in the report. Some things are never offset, whatever the policy: CI failures,
features, runtime checks, reviews, coverage, security, and the exported API. A `never` entry, built in or configured,
names a check, a finding kind, an indicator, an indicator group (`coverage` names `coverage/lines`),
or an aspect; a finding it names is never lowered, and an indicator it names that got worse cancels
every rule, so a coverage drop cannot be bought back.

## Requirements per work type

Offsetting rules only lower. Requirements in the base branch's policy raise: what the pull request's
[work type](../../work/classification.md#pull-requests) must meet, whatever the net.

```yaml
verify:
  tradeoff:
    require:
      # a refactor must not add complexity or coupling
      - workType: refactor
        notWorse: [complexity/cyclomatic-total, graph/cycles, graph/max-fan-out]
        slack: 0.5
      # a signal fix must lower the indicator of the rule it fixes
      - workType: signal-fix
        improves: rule
```

| Field      | Means                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| `workType` | The work types the requirement holds for                                                                  |
| `notWorse` | Indicators, or groups (`complexity` names every `complexity/…`), that must not get worse by over `slack`  |
| `improves` | Indicators that must improve; `rule` is the indicator of the Improve rule the pull request's branch names |
| `slack`    | How many of its scales a `notWorse` indicator may get worse by; 0 by default                              |

Each indicator a requirement names is met, not met, or not checked: an indicator neither revision
measured, or the base did not, and `improves: rule` on a pull request that names no Improve rule,
are not checked and raise nothing. Every `notWorse` indicator not met raises one
`tradeoff/requirement-unmet` finding ([verdicts](../../interfaces/verdicts.md#kinds)), `decide` by
default, and every `improves` indicator not met (unchanged or worse) one `tradeoff/no-effect`
finding, `reject` for an Improve pull request and `decide` otherwise
([reject](../../interfaces/verdicts.md#reject)), each with the indicator as its subject and the move
in its message. An Improve pull request also raises `tradeoff/no-effect` (subject: the rule) when
every signal its marker claims to fix is still on the head. Its fingerprint is its kind,
the work type, the check, and the indicator, so it stays the same across heads and a
`/tolva accept <fingerprint>` reads the same on the next push. No offsetting rule lowers it: the
check `tradeoff` is built into `never`.

Without `require`, the built-in requirements hold, conservative on purpose: a `refactor` must not
worsen `complexity/cognitive-total` or `graph/cycles`, and a `signal-fix` must improve its rule's
indicator. `complexity/cyclomatic-total` is left out of them, since extracting a function adds one
by itself. A `require` list replaces them, and `require: []` turns them off.

## The owner decides what is ambiguous

When the net is `neutral` and a trade-off finding (`transition/over-budget`, `indicators/breach`, or
a kind an offsetting rule names) still blocks or needs a decision after the rules, Verify asks the
[`tradeoff`](../../interfaces/decisions.md#topics) decision on the pull request in place of the
generic verdict question. It is answered like the verdict, with `/tolva accept [fingerprint]` or
`/tolva reject`, by the same comments, so the verdict's resolution settles it too. An improved or
worse net asks nothing beyond the verdict.

### Intent check

Optionally, one bounded `judge-tradeoff` call ([tasks](../../work/tasks.md)) reads the pull
request's title and body and the computed table, and answers whether the stated intent justifies
what got worse: `justified: yes | no | unclear` and one line of reason. It is called only when:

- the net is `neutral` and the `tradeoff` decision is asked;
- the base branch's `verify.tradeoff.judge` is true, or the work type's recipe names an agent for
  it (`recipes.<type>.agents.judge-tradeoff`, [configuration](../../work/configuration.md));
- not under `--ci`, and the day's budget for `verify` has room; the work type's budget caps the
  call's cost, as for `judge-case`.

Its answer is evidence shown with the decision, never a number: it changes no delta, net, class,
effect, or verdict, and the owner still answers the decision. A head is judged once; a later run on
the same head reuses the recorded answer. The pull request's text goes into the task's attachments
only, never its instructions. Off by default.

## Recording

`stage:verify` records a `tradeoff/result` event beside the `verdict` of every head
([run log](../../structure/run-log.md#kinds)): every delta with its scale, weight, and score, the
net and its class, the change's values, the functions that changed most, each offsetting rule with
whether it applied and why, each requirement's indicators met or not and why, how size-like
indicators were scored (relative or absolute, why, the growth, and the absolute net) with each
relative delta's expected head, excess, and absolute score, the findings it
lowered, the fingerprints a `tradeoff` decision asked about, and the intent check's answer. The Verify
[report](report.md) shows the same as its Trade-off section.

## Repository level

The same numbers, read over time. Each commit `quality:record` wrote to `tolva/history` is scored
against the commit recorded before it, as a pull request is against its base: every indicator a
rule describes and both commits recorded, normalized by its scale, signed so better is positive,
capped at ±3, and weighted by its aspect's weight in the repository's purpose. The scales and the
neutral band are those of the repository's `verify.tradeoff`; a raw value's 5% scale is of the
earlier commit's value. Indicators no rule describes are left out.

A recorded commit has no work type, and most growth on the default branch is intended, so a
[size-like](#size-like-indicators) indicator is always scored by its move beyond growing at the
earlier commit's density of `metrics/code-lines`: the aspects chart quality per line, not the size
of the code base. `verify.tradeoff.normalize.indicators` picks the size-like set here too, and
`indicators: []` scores every commit by absolute deltas; `workTypes` and `origins` apply to pull
requests only. So a merged refactor that shrinks the code at the same density earns its credit in
its own pull request's net, shown beside, not in the aspect scores.

| Number            | Is                                                                                                    |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| Aspect score      | The sum of its indicators' scores from the window's first commit to a commit, one point per commit    |
| Net               | The sum of the aspect scores at the latest commit, classed by the neutral band                        |
| Trend             | The least-squares slope of a score per commit over the window, three commits or more                  |
| Biggest movers    | The five indicators whose scores summed furthest from zero over the window                            |
| Who pays for whom | Each aspect that gained paired with each that lost, with the commits where one rose as the other fell |

The window is the last 30 recorded commits by default. It is deterministic: the same history,
purpose, and policy give the same numbers. Beside it, each merged pull request's own net comes from
its last `tradeoff/result`, so a reader sees which merges moved the repository. `quality:tradeoff`
shows all of it ([CLI](../../interfaces/cli/quality.md#qualitytradeoff)), `repo:status` the aspects
and who pays, and the web UI an aspects panel with the net charted per commit.
