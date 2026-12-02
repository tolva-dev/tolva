---
title: Install
description: Install the tolva CLI and check what it can see on your machine.
sidebar:
  order: 2
---

## Requirements

- **Node.js 24 or later** (the `engines` field of `@tolva/cli`).
- **git.**
- **A GitHub credential**: `GH_TOKEN`, `GITHUB_TOKEN`, or a logged-in `gh` CLI. See
  [identity](identity.md) for acting as a GitHub App instead.
- **For agent work** (reviews, agent fixes, Build, repairs): [Claude Code](https://docs.anthropic.com/en/docs/claude-code)
  or [Codex](https://github.com/openai/codex), installed and logged in. Everything deterministic
  works without them.

## Install the CLI

```sh
npm install --global @tolva/cli
tolva help
```

`tolva help` lists every command by category, with what it may change. Commands are named
`<category>:<command>`, and the common ones have short aliases (`tolva init` is `repo:init`,
`tolva verify` is `stage:verify`). The full list is the [CLI reference](../reference/cli.md).

Every command takes `--json`, and every command that writes takes `--dry-run`.

## Check your setup

In a clone of a repository:

```sh
tolva repo:doctor
```

`repo:doctor` checks the Node.js version, git, the configuration, the recipes, the purpose, the fix
tools, the local analysis tools the repository's modules need, and who tolva acts as. Each check is
`ok`, `warning`, or `problem`, with a fix when it is not `ok`. It exits with 1 when any check is a
problem. Missing analysis tools are warnings: the modules that need them are skipped, and the rest
run. [Troubleshooting](../guides/troubleshooting.md) covers the common ones.

## Where things live

| What                     | Where                                                                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Repository configuration | `.tolva/` in the repository: [`config.yml`](../reference/repository-config.md), purpose, features, knowledge                        |
| Owner configuration      | `$TOLVA_CONFIG`, else `$XDG_CONFIG_HOME/tolva/config.yml`, else `~/.config/tolva/config.yml` ([keys](../reference/owner-config.md)) |
| Run log                  | `$TOLVA_RUN_LOG`, else `$XDG_STATE_HOME/tolva/runs.sqlite`, else `~/.local/state/tolva/runs.sqlite`                                 |
| Daemon clones            | `$XDG_CACHE_HOME/tolva/clones`, else `~/.cache/tolva/clones`                                                                        |

Repository settings travel with the code and are read from the default or base branch. Machine
settings (repositories, agents, the app, budgets, notifications) stay in the owner configuration.
