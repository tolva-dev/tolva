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
  once the code moves. tolva counts the comments that are neither outdated nor in a resolved thread
  (read through the GraphQL API; when it does not answer, resolved threads still count).

## Copilot code review

Written from GitHub's public description of the format; the test payloads are fabricated from it,
not recorded, and the adapter should be checked against a real pull request:

- Copilot submits a review as `copilot-pull-request-reviewer[bot]` with the state `COMMENTED` on the
  commit it reviewed. A submitted review for the head means it finished; a review whose body says it
  "wasn't able to review" any files reports `error`. Copilot has no check run to wait on, so a
  pull request it never reviews keeps `tolva/review` waiting.
- Its findings are inline review comments by `Copilot`, in plain prose with optional suggestion
  blocks and no severity label. `[nitpick]` marks a low finding; otherwise the wording decides
  (security, crashes, races, inverted logic: high; typos, naming, readability: low; else medium).
  The first sentence is the title. Outdated and resolved comments are skipped as for CodeRabbit.

## Greptile

Written from Greptile's public output format; the test payloads are fabricated from it, not
recorded, and the adapter should be checked against a real pull request:

- With its status check enabled, a gate named `Greptile Review` runs on the head: `pending` waits,
  `success` or `failure` means it reviewed, anything else reports `error`.
- Without the check, its summary by `greptile-apps[bot]` (marked `<!-- greptile_comment -->` or
  headed "Greptile Summary") finishes the review: a review submitted on the head, or a comment that
  names the head's short SHA as the last reviewed commit.
- Its findings are inline review comments by `greptile-apps[bot]`. Current comments carry a P0 to
  P3 badge (P0 and P1: high, P2: medium, P3: low) and a bold title; older ones start with a bold
  `logic:` (medium), `syntax:` (high), or `style:` (low).

## Open points

- The Copilot code review and Greptile adapters were written from public formats and fabricated
  payloads; confirm the bot logins, completion markers, and severities on real pull requests.
- Whether external findings should be refuted by default; today it is opt-in.
