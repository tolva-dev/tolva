# Integrations

tolva's value is in combining judgments and carrying changes to a merge, not in doing every job
itself. Each stage capability has a contract, and an implementation can be tolva's own or an
external component. tolva does not run external components; it reads their output and normalizes it
into the same contract.

| Capability         | Contract                                       | tolva's own                      | External components                       |
| ------------------ | ---------------------------------------------- | -------------------------------- | ----------------------------------------- |
| Review             | Pull request head → findings, summary, verdict | Agent code and dependency review | CodeRabbit, Copilot code review, Greptile |
| Static evidence    | Commit → signals                               | Modules                          | CodeQL, Semgrep, SonarCloud, Codecov      |
| Dependency updates | Repository → update pull requests              | Improve's dependency modules     | Dependabot, Renovate                      |
| Merging            | Verified head → merge                          | `stage:land`                     | GitHub merge queue                        |
| Agent runs         | Prompt → result                                | —                                | Claude Code, Codex                        |

## Reviews

```yaml
# .tolva/config.yml
review:
  code: [coderabbit] # reviewers for changes by people, Build, and Improve
  dependency: [tolva] # reviewers for Dependabot and Renovate
```

- An adapter per reviewer reads its output, for example CodeRabbit's pull request review on the
  head, and reports whether it finished, its findings with severities, and its summary.
- `tolva/review` stays one status that combines the configured reviewers, so land rules keep
  checking a single context.
- External findings can go through tolva's refutation pass, so noise from any reviewer is reduced
  the same way; this is a per-repository setting because it costs agent time.

## Open points

- The exact output each external reviewer produces (review format, severity markers, how to tell
  it finished) must be confirmed on real pull requests before writing its adapter.
- Whether external findings are refuted by default.
