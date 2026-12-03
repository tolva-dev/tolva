---
title: Trust and safety
description: Why a pull request cannot change its own rules, when repository code runs, and what agents can and cannot touch.
sidebar:
  order: 6
---

tolva acts on your repositories with your credentials, runs coding agents, and verifies pull
requests from strangers. These rules bound what any of that can do.

## Policy comes from the base branch

Configuration, recipes, guidance, plugins, claim cases, and runtime checks are read from the default
or base branch, never from the pull request. A pull request that edits `.tolva/config.yml` changes
what judges later pull requests only after it is merged. Commands that judge a pull request
(`verify`, `review`, `land`, `revise`) refuse to run on an invalid base config rather than fall back
to the working tree.

## No repository code by default

| What                           | Runs repository code                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Runtime checks in CI           | Yes, in CI's sandbox, as the tests already do                                                                 |
| Runtime checks on your machine | Only with `runtime.local: true` in the owner config                                                           |
| The daemon's `record` loop     | Only merged code, only when the default branch sets `record.runtime: true`; `runtime.record: false` vetoes it |
| Local analysis tools           | Never from the repository; a tool that would load repository code needs an opt-in on the default branch       |
| Fix commands                   | Run in a worktree with scripts and plugins switched off                                                       |
| `tolva init`                   | Writes the runtime setup it finds commented out, for you to read                                              |

A machine that verifies pull requests from strangers should leave `runtime.local` off, or run in a
sandbox.

## Agents never hold forge tokens

- Agent CLIs get an allowlisted environment: what they need to start and log in, never `GH_*`,
  `GITHUB_*`, `GIT_*`, `TOLVA_*`, or any forge credential. `agents.env` in the owner config adds
  variables you name, such as cloud credentials; forge credentials are dropped even then.
- An agent returns **intents**, not actions. Commits, pull requests, comments, reviews, and merges
  are performed by tolva's code from those intents, which it may drop with the reason recorded. The
  `intents` policy in the repository config can lower how far they are trusted, never raise it.
- The private key of the GitHub App and every token stay out of prompts.

## Untrusted text is data

Text from outside tolva's code (issue and pull request bodies, diffs, findings, test output, model
output) reaches an agent only as data in the user prompt, never in its instructions. Text tolva
writes back to GitHub is shaped first: comments removed, so no one can forge tolva's markers, and
lengths capped.

## A fork cannot pass as tolva

tolva tells its own pull requests apart by their branch: `tolva/improve/…` is an Improve change,
`tolva/build/…` and `tolva/features/…` are Build's, `tolva/release/next` is a release candidate. Policy depends on that origin (the diff budget,
land rules, which runtime checks run, the work type, and the trust rates), so a branch name counts
only when the head branch lives in the repository itself. A pull request from a fork is a person's
change whatever its branch is called, and so is one whose fork was deleted: it gets no tolva diff
budget, no `improve` or `build` land rule, no work-type marker read from its body, no Revise push,
and it never counts toward Improve's WIP and cool-down, Learn's lessons, Build's progress, the
claim cases proposals, or a release: a fork's `tolva/release/next` is never verified as a candidate
and never tagged.

Pushing a branch to the repository itself takes write access, which already lets someone merge or
change the configuration, so a same-repository branch is trusted by its name. tolva does not also
require the run log to show that it pushed the branch: the run log is local to one machine, and a
verdict must come out the same in CI and on a second machine. Where tolva only suppresses its own
work (an open claim cases proposal), it does check the run log as well.

## One writer

Every outbound write goes through one writer, which owns:

- **identity**: who the write is made as;
- **the hold**: an open `tolva:hold` issue stops every write that changes code, branches, or
  history;
- **compare-and-set**: a merge or push happens only if the head has not moved since it was read;
- **rate limits**: one new issue per run, one decision issue per repository per day, one comment
  per subject, head, and source by default (`writes.limits`);
- **the run log**: every write and its outcome is recorded.

`--dry-run` runs the same checks against the real forge and writes nothing.

## Trust is declared

Nothing merges by default. How far tolva acts on its own is policy you write, per origin and area:

| Level          | tolva may                                 | Expressed by                                 |
| -------------- | ----------------------------------------- | -------------------------------------------- |
| Comment        | Report that a change is ready             | No land rule, or a land rule's `comment`     |
| Gate           | Set a required status that blocks merging | `tolva/verify` required in branch protection |
| Act on its own | Push repairs, merge                       | A land rule's `merge`; `revise.push`         |

`tolva operate:rates` shows, per origin and Improve rule, how often pull requests merged, were
reverted, or needed a person, the numbers to look at before you widen a land rule.

## Everything is recorded

The run log is a local SQLite file of every signal, verdict, decision, agent call (with its cost),
and write, as typed events. `tolva operate:log` reads it; the [event reference](../reference/run-log-events.md)
lists its kinds. Events past `runLog.retentionDays` (default 90) are pruned to counts.

Security issues: see
[SECURITY.md](https://github.com/tolva-dev/tolva/blob/main/SECURITY.md).
