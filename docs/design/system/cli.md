# CLI

Every capability is a CLI command first. The daemon and the web UI call the same operations.

## Commands

```
tolva init                 Set up a repository (below)
tolva check [module|rule..] Detect: print signals as a table, JSON, or SARIF
tolva modules              List available and enabled modules and their requirements
tolva fix [signal..]       Fix: deterministic fixes; --agent also handles the residue
tolva improve              Run one Improve pass: detect, select, fix, verify, open a pull request
tolva verify <pr>          Run Verify on a pull request head: all layers, report, verdicts
tolva revise <pr>          Fix a change tolva did not produce after it failed Verify
tolva land <pr>            Run Land steps on a verified pull request until it waits or finishes
tolva build <idea>         Start or continue the planning discussion for an idea
tolva daemon               Run the scheduler and the reconcile loops
tolva serve                Run the web UI and API
tolva status               Purpose, features by status, indicators with drawdown and trend
tolva log [--repo]         Show the run log
```

Every command that changes something supports `--dry-run`, and every command can print JSON so CI
and the daemon consume the same output a person reads.

## `tolva init`

Sets a repository up once and opens the result as a pull request; it never pushes to the default
branch.

| Step | Kind | Result |
| --- | --- | --- |
| Detect facts | Deterministic | Languages, package managers, test runners, existing CI, release setup |
| Investigate | Agent | How to start the app, critical paths, how coverage can be measured |
| Configure | Deterministic | `.tolva/config.yml`: enabled modules, thresholds, commands, policy overrides |
| Draft purpose | Agent | `.tolva/purpose.md` for the owner to correct |
| Draft features | Agent | `.tolva/features/`, marked `invariant` only where claims already pass |
| Record knowledge | Agent | `.tolva/knowledge.md`: architecture notes and conventions for agents |
| Labels | Deterministic | Create the labels tolva uses |
| CI | Deterministic | Add the reusable workflows, or map existing jobs to the CI contract |
| Baseline | Deterministic | Run `tolva check`, record initial indicator values as high-water marks, report signals |

`tolva init --update` re-runs detection and proposes changes when the repository has drifted.

## Configuration layers

| Layer | Location | Contents |
| --- | --- | --- |
| Repository | `.tolva/config.yml` in the repository | Purpose, features, modules, indicator overrides, commands, repository policy |
| Owner | `~/.config/tolva/config.yml` | Repositories, agents, global policy, notifications, limits |
| Secrets | Environment | Tokens and API keys |

Repository config travels with the code; owner config never enters a repository.
