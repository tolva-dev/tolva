# Concepts

The nouns tolva works with. What they are for is described in the [model](../model/README.md).

| Noun        | In one line                                                                        |
| ----------- | ---------------------------------------------------------------------------------- |
| Signal      | A piece of a gap a deterministic check found                                       |
| Work        | One thing worth doing on one subject, such as a planned issue or a rule's findings |
| Work type   | What kind of work it is, such as `bug-fix`; decides the recipe                     |
| Recipe      | The ordered steps that do a work type                                              |
| Task        | One step of a recipe as it runs: an agent call or a deterministic step             |
| Task kind   | What an agent task is: its mode, result schema, and allowed intents                |
| Attempt     | One try of a task                                                                  |
| Evidence    | What a step left behind to show why it passed                                      |
| Change      | A pull request, whoever opened it                                                  |
| Verdict     | The result of one verification against one exact commit                            |
| Policy      | Declarative rules that say what tolva may do with a change                         |
| Trust level | How far policy lets tolva act on its own for one kind of work                      |
| Run log     | The append-only record of everything tolva saw and did                             |
| Work item   | The scheduler's proposal to run a loop on one subject                              |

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
runs, so tolva can deduplicate work and remember rejected fixes.

## Work

One thing worth doing on one subject: a planned issue, one rule's findings, a pull request to
judge. Every work has one **work type** (`feature-slice`, `signal-fix`, `bug-fix`, `refactor`,
`dependency-update`, …), decided deterministically where code can tell and overridable by a person
([classification](../work/classification.md)). The type selects one **recipe**, the ordered steps
that do it, with their conditions, gates, and required **evidence** ([recipes](../work/recipes.md)).
A work may split into child work, such as a spec into planned issues.

| Work                        | Started by                          | Done when                                              |
| --------------------------- | ----------------------------------- | ------------------------------------------------------ |
| A planned issue (Build)     | An approved spec, split by its plan | Its pull request merges, and its claims pass           |
| A rule's findings (Improve) | One signal or signal group          | Re-running the rule no longer reports the fingerprints |

## Task

One step of a recipe as it runs on one work, or one judgment call a stage makes around it: an
agent call, or a deterministic step that is code. An agent task has a **task kind**, which fixes its
mode (judgment or edit), its result schema, its prompt's kind layer, and the intents it may propose
([tasks](../work/tasks.md)). A task may run as several **attempts**: retries, best-of-N, or the
members of a review panel ([attempts](../work/attempts.md)).

## Work item

What a scheduler loop proposes: one subject worth looking at, of one kind (`verify`, `review`,
`improve`, `build-implement`, …), with the facts that rank it ([scheduler](../structure/scheduler.md#work-item)).
A work item carries no write; running one may take up one work.

## Change

A pull request in any state, regardless of who opened it. Verify and Land work on changes, not on
work. A change records its origin (`build`, `improve`, `learn`, `dependency`, `human`) because policy depends
on it. A registered update bot that owns the pull request makes it `dependency`; otherwise tolva's
branch names make it `improve` (`tolva/improve/`), `learn` (`tolva/learn/`), or `build` (`tolva/build/`, `tolva/features/`,
`tolva/release/`),
but only when the head branch lives in the repository itself. A fork's branch, named however it
likes, is `human`, and so is one whose head repository the forge does not report (a deleted fork).
The same rule covers every other place tolva reads its own branch names on a pull request: Improve's
WIP and cool-down, Learn's declined improvements, Build's feature and implementation branches, Release's candidate
and the merged candidate it tags, the claim cases proposals, and the daemon's revise order all ignore fork pull requests.

## Verdict

The result of one verification against one exact commit.

```yaml
check: tolva/verify
sha: 9a1b2c… # verdicts never carry over to another commit
result: pass # pass | fail | error
evidence: [...] # commands, outputs, findings, signal before/after
```

## Policy

Declarative rules, read from the default branch's `.tolva/config.yml` (and, for land rules, the
owner config after it), that map a change to what tolva may do. No rule means the cautious
default.

```yaml
land: # the first match decides; with none, tolva only comments
  - match: { origin: dependency, update: [patch, minor] }
    action: merge
  - match: { origin: improve, area: docs } # areas come from `areas:`
    action: merge
verdicts: # the effect of a finding; the first match decides, then the defaults
  - match: { kind: review/finding, origin: [improve, build], severity: [medium, high] }
    effect: block
intents: # how far a model's proposed writes are trusted; may only lower the default
  comment: record
```

Land rules match on `origin`, `update`, `author`, `label`, and `area`, and decide `merge` or
`comment` ([Land](../stages/land.md)). Verdict rules match on `check`, `kind`, `severity`, `subject`,
`origin`, and `area`, and decide `block`, `decide`, or `inform` ([verdicts](../interfaces/verdicts.md)).
The intent policy is per intent kind: `perform`, `record`, or `drop`
([intents](../interfaces/agent-contract.md#intents)).

## Trust level

| Level | tolva may                                 | Expressed by                                            |
| ----- | ----------------------------------------- | ------------------------------------------------------- |
| L0    | Comment                                   | A land rule's `comment` (the default); recorded intents |
| L1    | Set a required status that blocks merging | Verify's verdict on the head                            |
| L2    | Act on its own: push fixes, merge         | A land rule's `merge`; the origins Revise pushes to     |

A trust level belongs to a kind of work: an origin, or for Improve an origin and a rule, so one
noisy rule never lowers the trust of the others. Raising a level is a policy change backed by the
run log's merge, revert, and override rates ([trust](../model/learning.md#trust)), never an
automatic one.

## Run log

An append-only, local record of every signal, work, task, verdict, action, human override, and
indicator value, as typed events ([run log](../structure/run-log.md)). It is the evidence behind
trust levels and [learning](../model/learning.md), and the history the web UI shows; indicator
trends come from the `tolva/history` branch, which CI shares.
