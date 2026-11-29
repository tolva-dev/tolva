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

## CodeRabbit

Confirmed on real pull requests (unhappychoice/tapline, 2026-11):

- A check run named `CodeRabbit` from the `coderabbitai` app runs on every head. `success` with
  the title `Finished` means it reviewed the head; `neutral` with `Review rate limited` means it
  did not.
- Its findings are inline review comments by `coderabbitai[bot]`. Each starts with a line like
  `**Major** · **Functional Correctness** · **Quick win**` (an icon precedes the label), then a bold
  title, then the reasoning. Labels seen: Major, Minor; CodeRabbit also documents Critical and
  Trivial.
- Comments from earlier heads stay on the pull request; GitHub marks them outdated (`line: null`)
  once the code moves. tolva counts the comments that are not outdated, which still includes
  threads a person resolved without changing the code.

## Open points

- The output of the other reviewers (Copilot code review, Greptile) must be confirmed on real pull
  requests before writing their adapters.
- Resolved review threads need the GraphQL API; until then a resolved but unchanged CodeRabbit
  comment still counts.
- Whether external findings should be refuted by default; today it is opt-in.
