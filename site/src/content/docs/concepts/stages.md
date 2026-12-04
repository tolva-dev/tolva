---
title: Stages
description: Build, Improve, Verify, Review, Revise, Land, and Learn, what starts each, and what each may never do.
sidebar:
  order: 3
---

Producing, judging, and merging are separate stages, so whoever writes a change never grades it.
Each stage is one CLI command; the [daemon](../getting-started/daemon.md) proposes them as work.

| Stage   | Command         | Starts from                                                              | Produces                                        | Writes code              |
| ------- | --------------- | ------------------------------------------------------------------------ | ----------------------------------------------- | ------------------------ |
| Build   | `stage:build`   | An idea you moved to discussion                                          | A spec, features, planned issues, pull requests | Yes                      |
| Improve | `stage:improve` | Signals on the default branch                                            | One pull request per rule                       | Yes                      |
| Verify  | `stage:verify`  | Any pull request head                                                    | `tolva/verify` and a report                     | Never                    |
| Review  | `stage:review`  | A head the gate passed                                                   | `tolva/review` and a pull request review        | Never                    |
| Revise  | `stage:revise`  | A pull request with failing checks or a conflict                         | A repair push, or a rebase request              | Only to repair           |
| Land    | `stage:land`    | A verified head                                                          | A merge, or an escalation                       | Only to update the base  |
| Learn   | `stage:learn`   | Improve pull requests closed unmerged, candidates the fix agent declined | A pull request with ignore entries              | Only `.tolva/config.yml` |

## Build

Turns an idea into new behavior, through a conversation with you. A `tolva:idea` issue is triaged
first (`repo:triage`); `/tolva discuss` moves it into discussion rounds, where tolva researches,
asks questions, and drafts a spec. Nothing is planned or implemented before you answer
`/tolva approve`. The approved spec becomes `goal` features in a pull request you merge, then
planned issues, each implemented by one agent as one pull request. Done is proven by the claims
passing, not by the agent.

## Improve

Makes behavior-preserving changes that a rule asked for. Each run checks the default branch, picks
one rule's signals by indicator pressure, fixes them (the rule's own fix first, an agent for the
rest), re-runs the rule, and opens one pull request on `tolva/improve/<rule>`. Its gates:

- a WIP limit (`improve.wip`, default 2) and one open pull request per module by default;
- a cool-down: a rule whose pull request you closed unmerged is skipped for 30 days, and so are
  signals the fix agent declined or was blocked on;
- no test weakening, and a behavior guard that refuses a fix whose differential checks change.

A change that would alter behavior is not Improve's to make.

## Verify and Review

Verify judges every pull request head, whoever opened it, with evidence. It is two commands:

- **`stage:verify`**, the deterministic gate, in CI: CI checks, feature claims, indicators, new
  signals, patch coverage, the diff budget, and runtime checks.
- **`stage:review`**, the model layer, on your machine: a code review with a refutation pass, or a
  dependency review for update bots. External reviewers such as CodeRabbit can join it.

A finding without evidence can ask for a decision but never fail a change. What blocks is decided
by [verdict rules](../guides/verdict-and-land-rules.md).

## Revise

Repairs a pull request that cannot land as it is, then hands the new head back to Verify. It pushes
only to branches whose origin `revise.push` lists (default `build` and `improve`): it merges the
base, regenerates lockfiles, runs `revise.fix`, and calls an agent for failing tests or source
conflicts. A Dependabot or Renovate pull request that conflicts is asked to rebase instead. After
`revise.attempts` (default 3) it labels the pull request `tolva:needs-human`.

## Land

Merges heads Verify passed, and judges nothing. A land rule must allow `merge`; `tolva/verify` must
have passed on the exact head and `tolva/review` must not have failed or need a decision. Merges are
serial per repository: the next pull request is brought up to date with the new base and verified
again. Merges are merge commits, never squashes, and history is never rewritten. Its progress shows
as labels: `tolva:queued`, `tolva:updating`, `tolva:merging`, or `tolva:needs-human`.

## Learn

Compiles your decisions into the model. Today it proposes `improve.ignore` entries for Improve pull
requests you closed without merging: the fingerprints after one decline, the whole rule after two.
Nothing is learned silently; you merge or close its pull request.

## Origins

Every pull request has an origin, which selects its policy:

| Origin       | Pull requests from                                |
| ------------ | ------------------------------------------------- |
| `build`      | tolva's Build and feature branches                |
| `improve`    | tolva's Improve branches (`tolva/improve/<rule>`) |
| `dependency` | A registered update bot: Dependabot, Renovate     |
| `human`      | Everyone else                                     |

Verify and Land ignore the origin except through policy: it picks the land rule, the verdict rules,
the diff budget, and which runtime checks run.
