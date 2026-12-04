---
title: Set up a repository
description: Run tolva init to propose the configuration, a drafted purpose, and the gate workflow as one pull request.
sidebar:
  order: 4
---

`tolva init` (`repo:init`) sets a repository up once and opens the result as a pull request. It
never pushes to the default branch.

```sh
cd your-repository
tolva init --dry-run   # show what it would propose
tolva init --draft     # open the pull request, with an agent-drafted purpose and features
```

## What the pull request contains

| File or change                | What it is                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| `.tolva/config.yml`           | Enabled modules, commands, and policy for the [detected facts](#what-it-detects)             |
| `verify.runtime` block        | Setup and smoke checks read from your files, **commented out**: enabling them runs your code |
| `.tolva/purpose.md`           | Why the product exists and which qualities matter, for you to correct                        |
| `.tolva/features/`            | Features with claims, marked `invariant` only where the claims already pass                  |
| `.tolva/knowledge.md`         | Facts and conventions agents read with every task; tolva writes only between its markers     |
| `.github/workflows/tolva.yml` | The [measure, verify, and record jobs](gate.md), every action pinned to a commit SHA         |
| Labels                        | The labels tolva uses                                                                        |
| An identity section           | Who tolva will act as, and the secrets to add for an [app](identity.md#in-the-gate-workflow) |

It also runs a first check and records the initial indicator values as high-water marks.

Review the pull request like any other, correct the purpose and the features as you go, and merge
it. Nothing tolva does afterwards depends on files you did not merge.

## What it detects

Languages, package managers, test runners, existing CI, and release setup. When the repository
matches the CI steps of an ecosystem (JavaScript/TypeScript with vitest, Python with pytest, Go,
Rust, .NET, and others), the measure job installs, tests with JUnit and coverage, writes an SBOM,
and runs `tolva measure` on the reports; the verify job judges pull requests and the record job
records the default branch from the bundle it uploads ([the gate in CI](gate.md)). Otherwise the
measure job runs `tolva measure` alone, with a pointer to the steps to add. Which ecosystems are covered is in
[support](https://github.com/tolva-dev/tolva/blob/main/docs/support.md#ecosystems).

## Options

| Option          | What it adds                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `--draft`       | One agent task drafts the purpose, the features, and the knowledge file; without it they are templates                 |
| `--investigate` | One agent task reads the code, README, and CI for a setup command and up to five smoke checks the files do not declare |
| `--update`      | Re-runs on a repository set up already and proposes only what is new, from the branch `tolva/init-update`              |
| `--dry-run`     | Plans everything and writes nothing                                                                                    |

- `--draft` falls back to the templates, and says why, when the agent fails or declines.
- `--investigate` runs nothing: it only proposes commands, keeping each one only when it is a single
  shell line that stays off the network. They land in the same commented-out block, marked as found
  by an agent.
- `--update` merges new suggestions into the commented-out `verify.runtime` block, never touches a
  line you uncommented, and rewrites only tolva's sections of `.tolva/knowledge.md`. The workflow,
  and with `--draft` the purpose, are rewritten only while their last line (`tolva:generated`)
  shows nobody edited them since tolva wrote them; once you edit or remove one, it is yours. The
  features are not refreshed. With nothing new, it proposes nothing.

## After merging

- The gate runs on every pull request: see [the gate in CI](gate.md).
- Uncomment the runtime setup and smoke checks you have read, if you want them:
  [runtime verification](../guides/runtime-verification.md).
- Run [your first Verify](first-verify.md).
