---
title: Guides
description: Task-oriented guides for configuring and running tolva on your repositories.
sidebar:
  order: 0
  label: Overview
---

Each guide covers one task. They assume you have [set up a repository](../getting-started/init.md)
and know the [concepts](../concepts/index.md).

| Guide                                                | When you want to                                                 |
| ---------------------------------------------------- | ---------------------------------------------------------------- |
| [Verdict and land rules](verdict-and-land-rules.md)  | Decide what blocks a pull request and what tolva may merge       |
| [Runtime verification](runtime-verification.md)      | Run your application in Verify: claim cases, smoke, differential |
| [External reviewers](external-reviewers.md)          | Combine CodeRabbit, Copilot, or Greptile with tolva's review     |
| [Dependency updates](dependency-updates.md)          | Review and land Dependabot and Renovate pull requests            |
| [GitLab](gitlab.md)                                  | Run tolva on a gitlab.com or self-managed GitLab project         |
| [Bitbucket](bitbucket.md)                            | Run tolva on a Bitbucket Cloud repository                        |
| [Agents, models, and budgets](agents-and-budgets.md) | Pick agents per task and cap what they spend                     |
| [Notifications](notifications.md)                    | Hear about decisions by webhook, Slack, email, or desktop        |
| [Web UI](web-ui.md)                                  | See the state of your repositories and answer decisions          |
| [Container](container.md)                            | Run the daemon from the image, with a health check and a drain   |
| [Writing plugins](plugins.md)                        | Add checks, languages, reviewers, notifiers, or work types       |
| [Troubleshooting](troubleshooting.md)                | Find out why something was skipped or did not happen             |

Every configuration key and command is in the reference:
[repository configuration](../reference/repository-config.md),
[owner configuration](../reference/owner-config.md), and [CLI commands](../reference/cli.md).
