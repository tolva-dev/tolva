---
title: External reviewers
description: Combine CodeRabbit, Copilot code review, or Greptile with tolva's own review into one tolva/review status.
sidebar:
  order: 3
---

`stage:review` is tolva's model layer: a code review with a refutation pass, run on your machine on
heads the gate passed. External review services can take part in it. tolva does not run them; it
reads what they posted on the head and normalizes it into the same findings.

## Configure the reviewers

```yaml
# .tolva/config.yml
review:
  code: [tolva, coderabbit] # default [tolva]
  refuteExternal: true # run tolva's refuter over the external findings; off by default
```

| Reviewer     | Status | What tolva reads                                                                                     |
| ------------ | ------ | ---------------------------------------------------------------------------------------------------- |
| `tolva`      | ✅     | Its own agent review (Claude Code or Codex)                                                          |
| `coderabbit` | ✅     | The `CodeRabbit` check run, then its inline comments, by their Critical, Major, Minor, Trivial label |
| `copilot`    | 🟡     | Copilot's submitted review on the head and its inline comments                                       |
| `greptile`   | 🟡     | The `Greptile Review` check or its summary, and inline comments with P0 to P3 badges                 |

🟡: written from the services' public formats and not yet confirmed on real pull requests.

- `review.code: [coderabbit]` alone reads CodeRabbit instead of running tolva's agent.
- Comments that are outdated or in a resolved thread are left out.
- Dependency updates always get tolva's own [dependency review](dependency-updates.md);
  `review.code` does not apply to them.

## One status

`tolva/review` combines every configured reviewer, so land rules and branch protection keep checking
one context. tolva posts a pull request review only with its own findings, since the external
reviewers already commented; the review body lists each external finding with what tolva's refuter
said about it, when `refuteExternal` is on.

## Waiting and failures

- While a reviewer has not finished on the head, the review waits (`stage:review` exits with 3) and
  the daemon tries again on a later pass. Copilot has no check run to wait on, so a pull request it
  never reviews keeps `tolva/review` waiting.
- A reviewer that was rate limited, skipped the head, or failed makes a `review/unavailable`
  finding, which needs a decision by default. `/tolva accept` on the pull request, or a
  [verdict rule](verdict-and-land-rules.md), lets it through.

## Refutation

With `refuteExternal: true`, each external finding goes through the same refutation pass as tolva's
own: a finding the refuter disproves is dropped, and one it cannot check stays. It costs agent time,
which is why it is off by default.

Writing an adapter for another service is a plugin: see [writing plugins](plugins.md).
