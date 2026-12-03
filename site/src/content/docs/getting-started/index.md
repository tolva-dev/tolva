---
title: What tolva is
description: The loop tolva runs on a repository, what it automates, and what it never does on its own.
sidebar:
  order: 1
  label: What tolva is
---

tolva keeps a software repository healthy and moving with little of your attention. It runs on
your machine as a CLI (and a daemon that schedules the CLI), plus one GitHub Action that gates every
pull request in CI.

tolva is early (v0.0.x): commands and configuration may still change between releases. What works
today is listed in [support](https://github.com/tolva-dev/tolva/blob/main/docs/support.md#status).

## The loop

```
idea ──► Build ──┐
                 ├─► pull request ──► Verify ──► Land ──► merged, or needs a human
signal ─► Improve┘          ▲           │
                            └─ Revise ◄─┘ fail
bots and people ──► pull request ──► Verify ...
```

- **Build** turns ideas you approve into feature pull requests, after discussion rounds with you.
- **Improve** fixes what deterministic checks find on the default branch, with the check's own fix
  when it has one and a coding agent only for the rest.
- **Verify** judges every pull request head, whoever opened it: tolva, Dependabot, Renovate, or a
  person. The deterministic gate runs in CI; a model review runs on your machine.
- **Revise** repairs failing tests and conflicts on the pull requests it may push to, and asks
  update bots to rebase theirs.
- **Land** merges only the exact head Verify passed, one merge at a time, when your land rules
  allow it.

Each stage is explained in [stages](../concepts/stages.md).

## Principles in practice

- **Deterministic first.** Work starts only because a check found something (a _signal_), never
  because a timer asked an agent to look around.
- **Models propose, code acts.** An agent gets one bounded task, returns typed output, and never
  writes to GitHub. Commits, comments, reviews, and merges are made by tolva's code.
- **Whoever writes a change never grades it.** Verify is a separate stage with the same rules for
  every author.
- **You own the what.** You approve the purpose and the features; tolva owns the evidence, the
  measurements, and the code.

## Safety model

- **Policy comes from the base branch.** A pull request cannot change the rules that judge it.
- **No repository code by default.** Runtime checks run on your machine only when you opt in.
- **Agents never hold forge tokens.** Agent CLIs get an allowlisted environment, and text from pull
  requests reaches them only as data.
- **Every write goes through one writer**, which applies the hold switch, compare-and-set, rate
  limits, and the run log.
- **Nothing merges by default.** Without a land rule, tolva only comments that a change is ready.

The details are in [trust and safety](../concepts/trust-and-safety.md).

## Next

1. [Install the CLI](install.md).
2. [Choose who tolva acts as](identity.md).
3. [Set up a repository with `tolva init`](init.md).
