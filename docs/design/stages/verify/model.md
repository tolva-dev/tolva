# Model methods

Methods where a model reasons over the change. They cover what neither static nor runtime methods
can judge, such as intent, scope, and test quality, but their findings are the least
reproducible, so they carry the strictest evidence rules.

| Method             | Question it answers                                          | Fails when                                                                 |
| ------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Code review        | Are there bugs, security holes, or broken edge cases?        | A finding above the severity threshold survives verification               |
| Intent conformance | Does the diff do what the description, spec, or signal says? | Claimed behavior is missing, or the diff does things nobody asked for      |
| Acceptance check   | Does each acceptance criterion of the spec have evidence?    | A criterion has no passing case or test behind it                          |
| Test adequacy      | Do the new tests assert the behavior that changed?           | Tests only execute code, mirror the implementation, or were weakened       |
| Risk assessment    | How risky is this change, and where?                         | Never fails; its output drives [selection.md](selection.md) and the report |
| Change summary     | What should a person understand in one minute?               | Never fails; feeds the report                                              |

## Evidence rules

- Every finding cites `path:line` and either a reproduction or the reasoning that makes it wrong.
- **Findings are verified before they count.** A second pass tries to refute each finding; only
  findings that survive, or that come with a failing reproduction, can fail the verdict.
- **Panels.** When several agents review together, a finding counts only when every member that
  judged it confirms it (two members reporting it independently count as one confirmation); a
  split panel makes it disputed, which asks a person instead of blocking
  ([attempts](../../structure/recipes.md#attempts)). The pull request's
  [work type](../../structure/recipes.md#pull-requests) decides whether the review runs as a panel
  and with which members (`recipes.<workType>.attempts.review` or `.refute`).
- A finding that can be turned into a test is turned into one; the test, not the opinion, then
  decides.
- Style preferences are never findings.

## Independence

- The model that reviews a change is different from the one that wrote it when more than one is
  configured, so the same blind spots are not checked by themselves.
- The reviewer sees the diff, the stated intent, and repository knowledge, but not the author's
  reasoning, so it judges the result rather than the argument for it.
- Several reviewers can run on different aspects (correctness, security, intent) and their findings
  are merged and deduplicated before verification.

## Limits

Model verdicts alone never justify an L2 merge of a change that alters behavior. Policy may let
them block merging (L1) and must pair them with static or runtime evidence to act autonomously.
