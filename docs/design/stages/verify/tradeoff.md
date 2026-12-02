# Trade-off

Each Verify check judges one indicator alone: the diff budget counts lines, a breach compares one
value with its tolerance. A change that adds lines but removes duplication and lowers complexity
would be judged only by its size. The trade-off judges the change as a whole: every delta side by
side, one net score, and offsetting rules in policy that may lower a finding when the trade-off
justifies it. It is deterministic: no model computes, weighs, or overrides the numbers.

```
indicators base → head ──► delta / scale × weight ──► net ──► improved | neutral | worse
                                                        │
offsetting rules (base branch) ─────────────────────────┴──► lower a finding's effect, shown
neutral, and a trade-off finding still open ────────────────► `tradeoff` decision for the owner
```

## Deltas

For every indicator measured on the head, including [informational](../../model/quality.md)
ones such as `metrics/code-lines`, `complexity/cyclomatic-total`, `complexity/cyclomatic-max`,
`complexity/cognitive-total`, `metrics/files`, and the coupling and API surface of the import graph
(`graph/cycles`, `graph/max-fan-out`, `graph/avg-instability`, `api/exported-count`): the base value, the head value, and the delta.
An indicator the base did not measure has no delta and no score.

Beside them, the values of the change itself, shown but never scored, since each already raises its
own finding, which is what an offsetting rule weighs:

| Value                   | Means                                                             |
| ----------------------- | ----------------------------------------------------------------- |
| `change/product-lines`  | Product code lines changed, against the origin's diff budget      |
| `change/patch-coverage` | Patch coverage of the added lines, against `verify.patchCoverage` |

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
features, runtime checks, reviews, coverage, and security. A `never` entry, built in or configured,
names a check, a finding kind, an indicator, an indicator group (`coverage` names `coverage/lines`),
or an aspect; a finding it names is never lowered, and an indicator it names that got worse cancels
every rule, so a coverage drop cannot be bought back.

## The owner decides what is ambiguous

When the net is `neutral` and a trade-off finding (`transition/over-budget`, `indicators/breach`, or
a kind an offsetting rule names) still blocks or needs a decision after the rules, Verify asks the
[`tradeoff`](../../interfaces/decisions.md#topics) decision on the pull request in place of the
generic verdict question. It is answered like the verdict, with `/tolva accept [fingerprint]` or
`/tolva reject`, by the same comments, so the verdict's resolution settles it too. An improved or
worse net asks nothing beyond the verdict.

No model is called. A bounded judgment task that assesses whether the stated intent justifies the
trade-off may come later; it would read the recorded numbers and never compute or override them.

## Recording

`stage:verify` records a `tradeoff/result` event beside the `verdict` of every head
([run log](../../structure/run-log.md#kinds)): every delta with its scale, weight, and score, the
net and its class, the change's values, each offsetting rule with whether it applied and why, the
findings it lowered, and the fingerprints a `tradeoff` decision asked about. The Verify
[report](report.md) shows the same as its Trade-off section.
