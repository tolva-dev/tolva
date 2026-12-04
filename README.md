<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/brand/lockup-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/brand/lockup-light.svg">
  <img alt="tolva" src="docs/assets/brand/lockup-light.svg" height="48">
</picture>

# tolva

[![CI](https://github.com/tolva-dev/tolva/actions/workflows/ci.yml/badge.svg)](https://github.com/tolva-dev/tolva/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@tolva/cli)](https://www.npmjs.com/package/@tolva/cli)
[![License: ISC](https://img.shields.io/badge/license-ISC-blue)](LICENSE)

**The night shift for your repo.** tolva keeps a software repository healthy and moving with
little of your attention.

Changes come from two stages: Build turns ideas you approve into feature pull requests, and Improve
fixes what deterministic checks find on the default branch. Every pull request, whether from tolva,
Dependabot, Renovate, or a person, then passes the same Verify gate and leaves through the same
Land stage. Judgment is done by code wherever code can do it; coding agents get one bounded task at
a time, return typed output, and never write to GitHub themselves.

```mermaid
flowchart LR
  idea([idea]) --> Build
  signal([signal on main]) --> Improve
  Build -- pull request --> Verify
  Improve -- pull request --> Verify
  others([bots, people]) -- pull request --> Verify
  Verify -- fail --> Revise
  Revise -- new head --> Verify
  Verify -- pass on head X --> Land
  Land --> merged([merged, or needs a human])
```

tolva is early (v0.0.x): commands and config may still change between releases.

## What it does today

| Stage   | Today                                                                                                                      |
| ------- | -------------------------------------------------------------------------------------------------------------------------- |
| Build   | Idea triage, discussion rounds with the owner, spec approval, planning, and implementation by agents                       |
| Improve | Deterministic fixes first, an agent for the rest; WIP limit, budgets, cool-down, and a behavior guard                      |
| Verify  | Static checks, patch coverage, model review with refutation, dependency review, and runtime checks                         |
| Revise  | Repairs failing tests and conflicts on its own pull requests; asks update bots to rebase theirs                            |
| Land    | Land rules and a serial merge train; merges only the exact head Verify passed, escalates what it cannot                    |
| Daemon  | Runs the loops above across your repositories, with admission, budgets, and notifications (webhook, Slack, email, desktop) |

It works on GitHub with GitHub Actions, uses Claude Code or Codex as agents, and has rules for
JavaScript/TypeScript, Python, Java/Kotlin, Go, Rust, and more. The full matrix, and what is not
built yet, is in [docs/support.md](docs/support.md) (see [Status](docs/support.md#status)).

## Quick start and usage

You need Node.js 24 or later, git, and a GitHub credential. Agent work also needs
[Claude Code](https://docs.anthropic.com/en/docs/claude-code) or [Codex](https://github.com/openai/codex)
installed and logged in.

```sh
npm install --global @tolva/cli
tolva help            # every command, by category, with what it may change
tolva repo:doctor     # what tolva can see and use on this machine and repository
```

**Pick an identity.** tolva uses `GH_TOKEN`, `GITHUB_TOKEN`, or `gh auth token` by default and then
acts as you. To have it act as a bot instead, create a GitHub App with `tolva operate:app` and
install it; [the app guide](https://tolva-dev.github.io/tolva/getting-started/identity/) walks through it.

**Set up a repository.** In a clone:

```sh
tolva init --draft    # opens a pull request with .tolva/, the gate workflow, and a drafted purpose
```

`init` never pushes to the default branch. Review and merge its pull request; correct the drafted
`.tolva/purpose.md` and `.tolva/features/` as you go.

**Gate pull requests in CI.** The workflow `init` writes runs the tolva action on every pull
request, which posts the `tolva/verify` status and report:

```yaml
- uses: tolva-dev/tolva@v0
  with:
    lcov: coverage/lcov.info # optional reports: lcov, junit, sarif, licenses
```

**Run the rest locally.** Commands can be run one at a time:

```sh
tolva check           # measure quality and list signals
tolva improve         # open one pull request for the most pressing signals
tolva review <pr>     # model review of a pull request the gate passed
tolva land <pr>       # merge a verified pull request under the land rules
```

Or list repositories in `~/.config/tolva/config.yml` (`repositories: [owner/name]`) and run
`tolva operate:daemon`. By default it reviews, revises, and lands; add `--loops` to also improve,
build, and triage. A systemd unit is in [deploy/systemd](deploy/systemd/tolva.service), and the
[container guide](https://tolva-dev.github.io/tolva/guides/container/) runs it from the image.

Every command takes `--json`, and every command that writes takes `--dry-run`.

## Safety model

- **Policy comes from the base branch.** Config, recipes, guidance, and gates are read from the
  default or base branch, so a pull request cannot change the rules that judge it.
- **No repository code by default.** Runtime checks run on your machine only with `runtime.local`,
  tools that would load repository code need an opt-in on the default branch, and fix commands run
  with scripts and plugins switched off.
- **Agents never hold forge tokens.** Agent CLIs get an allowlisted environment without GitHub or
  tolva credentials, and text from pull requests, diffs, and tool output reaches them only as data
  in the user prompt.
- **Every write goes through one writer.** Comments, pushes, reviews, and merges are performed by
  tolva's code, which applies the hold switch, compare-and-set, rate limits, and the run log.

Details: [LLM boundaries](docs/design/structure/llm.md), [writes](docs/design/structure/writes.md),
and [SECURITY.md](SECURITY.md).

## Configuration

Repository settings live in `.tolva/config.yml` (with the purpose, features, and knowledge for
agents) and travel with the code. Machine settings, such as repositories, agents, the app, budgets,
and notifications, live in `~/.config/tolva/config.yml`. See
[configuration layers](docs/design/interfaces/cli/README.md#configuration-layers) and
[work configuration](docs/design/work/configuration.md).

## Learn more

- Docs site: <https://tolva-dev.github.io/tolva/>
- [Design](docs/design/README.md) and [stages](docs/design/stages/README.md)
- [CLI reference](docs/design/interfaces/cli/README.md)
- [Writing plugins](docs/guides/plugins.md)
- [Roadmap](https://github.com/tolva-dev/tolva/issues/125)
- [Contributing](CONTRIBUTING.md)

## License

[ISC](LICENSE)
