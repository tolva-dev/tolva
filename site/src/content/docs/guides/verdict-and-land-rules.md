---
title: Verdict and land rules
description: Decide which findings block a pull request, which need a person, and which pull requests tolva may merge.
sidebar:
  order: 1
---

Checks only report findings. Two lists of rules in `.tolva/config.yml` on the default branch decide
what happens next: **verdict rules** turn findings into a verdict, and **land rules** say what Land
may do with a verified pull request. In both, the first matching rule wins.

## Verdict rules

Each finding gets an effect:

| Effect   | Means                                               |
| -------- | --------------------------------------------------- |
| `block`  | The pull request cannot land as it is               |
| `decide` | A person has to say yes or no; tolva will not guess |
| `inform` | Shown in the report; does not change the verdict    |

One `block` makes the verdict `fail`; otherwise one `decide` makes it `needs-decision`; otherwise it
passes.

```yaml
# .tolva/config.yml
verdicts:
  - match: { kind: signals/new, severity: high } # new high-severity signals need a yes
    effect: decide
  - match: { kind: review/finding, origin: [improve, build], severity: [medium, high] }
    effect: block # tolva's own changes are held to their reviews
  - match: { kind: transition/over-budget, origin: dependency }
    effect: inform
  - match: { area: payments }
    effect: decide
```

A rule matches on `check`, `kind`, `severity`, `subject`, `origin` (`human`, `dependency`,
`improve`, `build`), and `area`. Each key takes one value or a list.

### Default effects

| Kind                                                                                                                            | When                                                                                                  | Default                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `ci/failed`                                                                                                                     | A CI check failed on the head                                                                         | `block`                                                                  |
| `features/claim-broken`                                                                                                         | A claim of an `invariant` feature fails                                                               | `block`                                                                  |
| `features/evidence-lost`                                                                                                        | Tests backing an `invariant` feature were removed                                                     | `block`                                                                  |
| `features/change-needs-owner`                                                                                                   | A change not by a person edits a feature                                                              | `decide`                                                                 |
| `indicators/breach`                                                                                                             | The change takes an indicator past its tolerance or trend                                             | `block`                                                                  |
| `coverage/patch-below`                                                                                                          | Patch coverage under `verify.patchCoverage`                                                           | `block`                                                                  |
| `runtime/smoke-failed`                                                                                                          | A smoke check fails on the head                                                                       | `block` if it passed on the base, else `inform`                          |
| `runtime/behavior-changed`                                                                                                      | A differential check's output differs                                                                 | `decide` for `improve` and `dependency`, else `inform`                   |
| `transition/over-budget`                                                                                                        | Product code changed exceeds the origin's budget                                                      | `decide`                                                                 |
| `transition/ignores-added`                                                                                                      | A tool's ignore file gains an entry                                                                   | `decide`                                                                 |
| `api/breaking-change`                                                                                                           | A public export or named re-export was removed, an export unexported, or its signature breaks callers | `decide`; `block` on a release candidate without a breaking version bump |
| `review/finding`                                                                                                                | A confirmed review finding                                                                            | `high` → `decide`, else `inform`                                         |
| `review/unavailable`                                                                                                            | The reviewer failed, was rate limited, or declined                                                    | `decide`                                                                 |
| `signals/new`, `indicators/drawdown`, `transition/tests-reduced`, `features/claim-progress`, `api/added`, `api/internal-change` | Information                                                                                           | `inform`                                                                 |

A model finding with no evidence is at most `decide`: a person can weigh an unexplained claim, but
it cannot fail a change on its own. A kind a plugin adds is `inform` until a rule says otherwise.
Only the public API counts: exports reachable from a package's entry points (package exports,
`lib.rs`, `__init__.py`, non-internal Go and Java packages), or from `api.entries`; breaking changes
elsewhere are `api/internal-change`.

### The diff budget

`transition/over-budget` bounds how much product code a person has to review in a change tolva
made: 300 changed lines for `improve`, 1,000 for `build`, no limit for people and dependency
updates. Tests, documentation, lockfiles, and generated files do not count.

```yaml
verify:
  budget: { improve: 500, human: 2000 } # null removes a limit
```

### Areas

`areas:` names groups of paths, for verdict and land rules to match on. An area matches a pull
request when every changed file is in it, so `area: docs` means a documentation-only change.

```yaml
areas:
  docs: ['docs/**', '**/*.md']
  payments: ['src/payments/**']
```

## Overrides

A person with write access overrides findings for one head with `/tolva accept`,
`/tolva accept <fingerprint>`, or `/tolva reject <reason>`
([first Verify](../getting-started/first-verify.md#answering)). A new push clears them. Overrides
are recorded with who, when, and why: a kind of finding people always accept is a candidate for
`inform`.

## Land rules

```yaml
# .tolva/config.yml
land:
  - match: { origin: dependency, update: [patch, minor] }
    action: merge
  - match: { origin: improve, area: docs }
    action: merge
  - match: { label: automerge }
    action: merge
```

| Key      | Matches                                                                   |
| -------- | ------------------------------------------------------------------------- |
| `origin` | `human`, `dependency`, `improve`, `build`                                 |
| `update` | `major`, `minor`, `patch`, `unknown`, read from the title's `from X to Y` |
| `author` | The pull request's author login                                           |
| `label`  | Any label on the pull request                                             |
| `area`   | An [area](#areas) covering every changed file                             |

`action: merge` lets Land merge; `action: comment` only reports that the change is ready. With no
matching rule tolva only comments. Land rules in the owner config apply after the repository's, for
every repository.

### What Land checks before merging

1. A land rule allows `merge`.
2. `tolva/verify` passed on the exact current head.
3. `tolva/review`, when present, passed and needs no decision.
4. The pull request merges cleanly on the current base; if the base moved, Land brings it in and
   the new head is verified again.
5. It is at the head of the repository's merge train: one merge at a time per repository.

Merges are merge commits, never squashes. A pull request Land cannot move on is labeled
`tolva:needs-human` with what was tried.

All keys are listed in the [repository configuration reference](../reference/repository-config.md).
