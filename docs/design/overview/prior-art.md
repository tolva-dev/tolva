# Prior art

Projects that overlap with tolva, surveyed in November 2026. Many call themselves software
factories. Most start from a ticket or spec and drive a coding agent to a pull request; tolva finds
its own work from deterministic measurements, fixes with scripts first, and lands every pull request
through one gate, including Dependabot, Renovate, and people's.

## Closest

| Project                                                                                      | Entry                                               | Goes as far as                               | Borrowed idea                                                            |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------ |
| [shipmill](https://github.com/shipmill/shipmill)                                             | Tick over GitHub state, fixed tiers                 | Merge, release, deploy, rollback (per stage) | Exit-coded merge gate; decision zones with floors; hold issue            |
| [Oven Spring](https://github.com/shinpr/ovenspring)                                          | Owner goal and backlog, Slack approval              | Merge with no human review                   | Approval bound to an exact SHA; held categories; re-check at merge       |
| [Optio](https://github.com/jonwiggins/optio)                                                 | Events and tickets                                  | Auto-merge (even with no checks)             | Pure `reconcile(snapshot)` with compare-and-set apply                    |
| [gh-aw](https://github.com/github/gh-aw), [Agentics](https://github.com/githubnext/agentics) | Actions events and schedules; agents find work      | Draft pull requests; merge is experimental   | Read-only agent, writes applied by scoped jobs; protected files; PR caps |
| [Stripe Minions](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents)  | Slack, tools, flaky-test tickets                    | Pull request for a human to review           | Blueprints; autofix before the model; two CI rounds then hand back       |
| [Superplane](https://github.com/superplanehq/superplane)                                     | Labeled issues, a daily proposal, Dependabot alerts | Pull request; humans merge                   | Readiness gate before auto-start; advisory scores as a check run         |

## Deterministic workflow, bounded agents

| Project                                                                                  | Notes                                                                             |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [Super Simple Software Factory](https://github.com/disler/super-simple-software-factory) | Typed envelopes, claim-versus-diff gates, write allowlist, protected grader files |
| [Shopify Roast](https://github.com/Shopify/roast)                                        | Ruby DSL mixing command and agent steps; cheap skips before model calls           |
| [DoorDash agentic-orchestrator](https://github.com/doordash-oss/agentic-orchestrator)    | Phase state machine; `complete_phase` contract rejected by the harness            |
| [continuous-claude](https://github.com/AnandChowdhary/continuous-claude)                 | Loop that opens, waits on checks, and merges; discards failed work                |
| [omp-maintainer](https://github.com/wolfiesch/omp-maintainer)                            | Self-hosted maintenance app; credential broker; fail-closed policy                |

## Ticket-to-PR factories and agent platforms

[OpenHands](https://github.com/OpenHands/OpenHands), [Symphony](https://github.com/openai/symphony),
[Gas Town](https://github.com/gastownhall/gastown), [addyosmani/factory](https://github.com/addyosmani/factory),
[AI Software Factory](https://github.com/coleam00/ai-software-factory),
[Mastra Factory](https://github.com/mastra-ai/softwarefactory-template), and the hosted
[Factory.ai](https://factory.ai), Devin, Copilot coding agent, Jules, and Codex cloud. They drive
agents from a backlog people write; none has a deterministic detection layer or a gate for pull
requests they did not open. [awesome-software-factories](https://github.com/varun1505/awesome-software-factories)
lists many more.

## Adjacent components

| Area                      | Projects                                                   |
| ------------------------- | ---------------------------------------------------------- |
| Dependency updates        | Dependabot, Renovate                                       |
| Review                    | CodeRabbit, Copilot code review, Greptile, PR-Agent, Kodus |
| Static evidence           | CodeQL, Semgrep, SonarQube, Codecov, OSSF Scorecard        |
| Deterministic refactoring | OpenRewrite and Moderne                                    |
| Merging                   | GitHub merge queue, Mergify, Bulldozer                     |

tolva sits beside these rather than replacing them; [integrations](../interfaces/integrations.md) lists the
ones it reads today and how they plug in.

## What no surveyed project does

- Finds work by measuring the repository with deterministic rules and indicators.
- Gives Dependabot and Renovate pull requests a dedicated review (most skip bot pull requests).
- Runs one Verify and Land gate for every origin under one policy with earned trust levels.
