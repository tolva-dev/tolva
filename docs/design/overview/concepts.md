# Concepts

The nouns tolva works with. What they are for is described in the [model](../model/README.md).

## Signal

A piece of a gap found by a deterministic check: a broken rule, or part of the distance between an
[indicator](../model/quality.md) and its target.

```yaml
rule: unused/export # which rule found it
target: src/legacy/format.ts # file, symbol, package, workflow, or repository
value: { exports: [formatDate] }
fingerprint: 3f9c… # stable hash of rule + target + normalized value
fixable: deterministic # deterministic | agent | none
```

A signal is the only way Improve work starts. The fingerprint identifies the same problem across
runs, so tolva can deduplicate tasks and remember rejected ones.

## Task

A unit of work with an origin and a done condition.

| Origin    | Created from                         | Done when                                              |
| --------- | ------------------------------------ | ------------------------------------------------------ |
| `feature` | A feature in `goal` status (Build)   | Its claims pass and the feature becomes `invariant`    |
| `signal`  | One signal or signal group (Improve) | Re-running the rule no longer reports the fingerprints |

## Change

A pull request in any state, regardless of who opened it. Verify and Land work on changes, not on
tasks.
A change records its origin (`build`, `improve`, `dependency`, `human`) because policy depends on it.

## Verdict

The result of one verification against one exact commit.

```yaml
check: tolva/verify
sha: 9a1b2c… # verdicts never carry over to another commit
result: pass # pass | fail | error
evidence: [...] # commands, outputs, findings, signal before/after
```

## Policy

Declarative rules that map a change or task to required verdicts and an allowed action.

```yaml
- match: { origin: dependency, update: [patch, minor] }
  require: [ci, verify]
  action: merge
- match: { origin: improve, rule: 'unused/*' }
  require: [ci, rule-resolved]
  action: merge
- match: { origin: human }
  require: [ci]
  action: comment
```

## Trust level

| Level | tolva may                                 | Typical use                             |
| ----- | ----------------------------------------- | --------------------------------------- |
| L0    | Comment                                   | Reviews, audit reports on releases      |
| L1    | Set a required status that blocks merging | Behavior verification                   |
| L2    | Act on its own: push fixes, merge         | Dependency updates, unused-code removal |

Policy assigns a level per kind of work. Raising a level is a policy change backed by the run log's
merge, revert, and override rates ([trust](../model/learning.md#trust)), never an automatic one.

## Run log

An append-only, local record of every signal, task, verdict, action, human override, and indicator
value, as typed events ([run log](../structure/run-log.md)). It is the evidence behind trust levels and
[learning](../model/learning.md), and the history the web UI shows; indicator trends come from the
`tolva/history` branch, which CI shares.
