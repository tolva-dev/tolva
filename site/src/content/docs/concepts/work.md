---
title: Work types and recipes
description: How a piece of work gets its type, which recipe does it, and how attempts and evidence are kept.
sidebar:
  order: 4
---

A **work** is one thing worth doing on one subject: a planned issue, one rule's findings, a pull
request to judge. Every work has one **work type**, and the type selects one **recipe**: the
ordered steps, gates, and required evidence that do it. A model never chooses what to work on.

## Built-in work types

| Work type           | What it is                                            | Recipe and steps                                               |
| ------------------- | ----------------------------------------------------- | -------------------------------------------------------------- |
| `feature-slice`     | One planned pull request of an approved spec          | `implement`: one `implement-plan` edit                         |
| `signal-fix`        | Findings of one rule, fixed without changing behavior | `improve-fix`: one `fix-signals` edit                          |
| `perf-improve`      | A slow benchmark made faster, behavior unchanged      | `perf`: benchmark the base → climb → same tests → no slowdown  |
| `bug-fix`           | A reported bug, reproduced by a failing test first    | `bugfix`: reproduce → fix → red on the base, green on the head |
| `refactor`          | A change of structure whose tests behave the same     | `refactor`: edit → the unchanged tests pass on base and head   |
| `dependency-update` | An update bot's dependency update                     | Names the dependency review that Review already runs           |

Plugins add work types, task kinds, and recipes ([writing plugins](../guides/plugins.md)).

## Classification

The first source that names a type decides:

1. **Override**: the latest `/tolva type <work-type>` on the issue or pull request.
2. **Rules**: the types' own rules over the work's origin, Improve rule, dependency jump, labels,
   and kinds of changed files. A `bug` label makes `bug-fix`, a `refactor` label `refactor`, an
   update bot's pull request `dependency-update`.
3. **Plan**: the type Build's plan gave a planned issue.
4. **Judgment**: one bounded `classify-work` call, only for free text, only when two or more
   candidates remain, and never in CI.
5. **Default**: `feature-slice` for Build's work; a person's pull request stays untyped.

On a pull request the type runs no recipe: it only picks the settings of the judgment calls on it
(the review's agents, panel, guidance, and budget). The Verify and Review reports say the type, why,
and how to change it.

## Attempts

A recipe step can run more than once, configured per task kind in `recipes.<workType>.attempts`:

| Strategy    | What it does                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| single      | Runs once; the default                                                                                  |
| `retry: N`  | Runs again while it fails, up to N more times                                                           |
| `bestOf: N` | Runs N attempts in separate worktrees and keeps one in code: passing, fewest new signals, smallest diff |
| `panel`     | Several agents review; a finding counts only when every member that answered confirms it                |
| `climb: N`  | Up to N rounds, each building on the last kept one; stops at the first round its gate does not keep     |

A split panel makes a finding `review/disputed`, which asks a person instead of blocking.

## Evidence and gates

Every gate is code. A step that requires evidence fails without it, and an agent step's evidence
comes from the checked result, never from what the model wrote about itself: the failing test a
reproduction added, the red-on-base, green-on-head run that proves it.

When a recipe proved more than one passing edit, the pull request body carries a **Recipe evidence**
block (each step's gate, agent, attempt kept, and evidence), and the Verify report repeats it. It is
marked stale once someone pushes a later head.

## Settings per work type

`recipes.<workType>` tunes guidance, the agent and model per task kind, attempts, a budget for one
work, and a diff limit. See [agents, models, and budgets](../guides/agents-and-budgets.md).
