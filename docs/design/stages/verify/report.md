# Report

When a person must review, their attention is the scarcest resource in the system. The report
exists to spend as little of it as possible while letting them trust the outcome.

## Shape

One comment per pull request, updated in place for each head:

1. **Verdict**: pass, fail, reject, or needs a decision, for head `abc1234` ([verdicts](../../interfaces/verdicts.md)).
2. **What changed**: the change summary in a few sentences, and its origin (spec, signal, author).
3. **Look here first**: the riskiest parts, each with `path:line` and why it matters.
4. **Evidence**: one line per method with result and link; runtime cases as a table with commands
   to rerun them; model findings that survived verification.
5. **Skipped**: methods not run and why (not applicable, unavailable, over budget).
6. **Decision needed**: when escalated, the exact question and the options.

## Rules

- Order findings by effect: what rejects the change, what blocks, then what needs a decision, then information, collapsed.
- Lead with what needs a person; collapse everything that passed.
- Every claim links to evidence a person can open or rerun.
- Never repeat the diff; point into it.
- When nothing needs a person, the report says so in one line.

## Layout

The `tolva/verify` comment is rendered by code from the verify outcome alone, with no model call.
Top to bottom, a person can stop reading as soon as they know what they need:

| Part              | Collapsed | Contents                                                                                                                                                                                                                                                                                     |
| ----------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headline          | no        | Verdict; what needs a person (`2 findings block the merge · 1 needs a decision`) and the answer commands of the [verdict](../../interfaces/decisions.md#topics) topic, or "Nothing needs a person."                                                                                          |
| Identity          | no        | Head commit (linked), base, origin, files and lines changed                                                                                                                                                                                                                                  |
| Work type         | no        | The pull request's [work type](../../work/classification.md#pull-requests), its source and reason, and that `/tolva type <work-type>` changes it (or sets one when nothing typed it)                                                                                                         |
| Blocks / Decision | no        | One line per `block` or `decide` finding: severity badge, message, evidence link, and `/tolva accept <fingerprint>` ready to copy                                                                                                                                                            |
| Overrides         | no        | Answers that applied to this head, and answers that did not count with why (wrong verb, no write access, before the push)                                                                                                                                                                    |
| CI                | yes       | Every check on the head with its conclusion and a link, failing first; in `--ci` the checks judge themselves                                                                                                                                                                                 |
| Indicators        | yes       | Indicators that moved: base → head, best, tolerance, base status → head status; unchanged ones only counted                                                                                                                                                                                  |
| Packages          | yes       | With [packages](../../model/packages.md): the packages the change touches and those depending on them, each with its moved indicators, new signals, and new breaches (reported, not gating)                                                                                                  |
| New signals       | yes       | Grouped by rule with severity, each `path:line` linked to the blob at the head; resolved signals counted                                                                                                                                                                                     |
| Transition        | yes       | Product code lines against the origin's budget, tests, documentation, and generated files apart, files and test files changed, transition findings                                                                                                                                           |
| Trade-off         | yes       | The [trade-off](tradeoff.md): each moved indicator base → head with its scale, weight, and net share, the change's values, the [gains](tradeoff.md#gains) per kind with each added and removed entry point and test, what went up and down, the net, each offsetting rule and why it applied |
| API               | yes       | The [exported API](static.md#api) against the base (the last release for a candidate): each breaking change first, then additions, or why it was skipped                                                                                                                                     |
| Features          | yes       | Feature changes and invariant evidence removed                                                                                                                                                                                                                                               |
| Patch coverage    | yes       | Percentage against the threshold; per file, the uncovered added lines folded into linked ranges (`3-5`, `9`)                                                                                                                                                                                 |
| Recipe evidence   | yes       | A pull request tolva opened from a recipe: each step's gate and evidence, how attempts were chosen, the commands (below)                                                                                                                                                                     |
| For information   | yes       | `inform` findings, except new signals the signals section already lists                                                                                                                                                                                                                      |
| Changed files     | yes       | Every file with lines added and removed, marked generated, test, or deleted; grouped by area when `areas:` is configured                                                                                                                                                                     |
| Footer            | no        | tolva version, the base branch and commit the policy was read from, and the command to re-run                                                                                                                                                                                                |

The recipe evidence comes from the latest `recipe/result` the run log has on the pull request
([recipes](../../work/evidence.md)), recorded by `stage:build --implement` or
`stage:improve` when it opened the pull request; only `build` and `improve` origins are read. It is
the same lines as the pull request body's block, with paths linked into the commit tolva opened, and
`tolva operate:log` commands for the recorded result and attempts. It is information only and never
changes the verdict. On a later push (Revise's, or a person's), Verify runs the recipe's
deterministic gates again on the new head, with the agent steps replayed from the recorded result
(no agent runs), records a fresh `recipe/result` at that head, and the section shows it with paths
linked into the head ([gates on later heads](../../work/evidence.md#verify-report)). That needs the
owner's `runtime.local: true` and never happens under `--ci`; when the gates were not run again, the
section is marked **stale** (`info`, never `pass`), says which head it checked, that the commits
after it were not checked, and why the gates were not run again.

Links point into the head commit (`/blob/<head>/<path>#L3-L5`), so they stay valid after later
pushes. Each section summary carries its result, so the closed comment reads as a checklist.

### Limits

GitHub rejects comments over 65,536 characters. Every list is capped (25 findings per effect, 50
informational findings, 50 checks, 30 indicators, 20 rules with 10 signals each, 30 coverage files,
50 changed files per area) with a `… N more` line. The headline, the findings that need a person,
and the footer always fit; collapsed sections are added in order while they fit, and any left out
are counted in one line above the footer.

### Example

```markdown
## tolva verify: ❌ fail

**2 findings block the merge · 1 needs a decision.** Answer in a comment with `/tolva accept [fingerprint]` or `/tolva reject [reason]`.

Head [`c3f8bb0`](…/commit/c3f8bb0…) · base `bbbbbbb` · origin `human` · 3 files +1700 −60

**Work type** `bug-fix` (rule: rule bug-label) · `/tolva type <work-type>` on this pull request changes it

### Blocks the merge

- 🔴 high · `complexity/function-length` went from ok to breach · [view](…/blob/c3f8bb0…/src/report.ts) · `/tolva accept efa06130424e11dd`
- 🟠 medium · `src/report.ts` lines 3, 4, 5, 9, 14 are not covered (patch 75%, threshold 80%) · [view](…#L3) · `/tolva accept 9011cb4837635a16`

### Needs a decision

- 🟠 medium · 1240 changed lines exceed the budget of 1000 · `/tolva accept c433e21f7a22ebe0`

### Checks

<details>
<summary>❌ <b>Patch coverage</b> · 75% of 20 added lines (threshold 80%)</summary>

| File                 | Uncovered | Lines                                  |
| -------------------- | --------- | -------------------------------------- |
| [`src/report.ts`](…) | 5         | [3-5](…#L3-L5), [9](…#L9), [14](…#L14) |

</details>

<!-- CI, Indicators, New signals, Transition, Features, For information, Changed files: same shape -->

---

<sub>tolva 0.0.2 · policy from `main` at [`ddddddd`](…) · re-run with `tolva stage:verify 5`</sub>
```

## Review

The `tolva/review` review is rendered the same way, by code from the review outcomes and the
shared verdict, with the same helpers (badges, head links, limits):

| Part                      | Collapsed | Contents                                                                                                                                       |
| ------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Headline                  | no        | Verdict; what needs a person and the answer commands, or "Nothing needs a person."; findings by severity, refuted and unverified, head linked  |
| Work type                 | no        | The work type the review ran with and how to change it, the same line as Verify's                                                              |
| Summary                   | no        | The reviewer's summary of the change                                                                                                           |
| Risk                      | no        | The risk level and the riskiest places, linked into the head (`upstream:` places stay plain)                                                   |
| Findings                  | no        | One row per confirmed finding of every reviewer: severity badge, title, `path:line` link, and `/tolva accept <fingerprint>` or the fingerprint |
| Outside the changed lines | yes       | The full text of findings not on an added line, which get no line comment                                                                      |
| External reviewers        | yes       | One section per reviewer (CodeRabbit): each finding with what tolva's refuter said (confirmed, refuted, unverified) and why                    |
| Dependency updates        | yes       | Per update: ecosystem, from → to, places referencing it here, upstream diff size, notes such as added dependencies                             |
| Footer                    | no        | tolva version, reviewer and refuter agents, calls, tokens, and cost, and the command to re-run                                                 |

A finding on an added line is also a line comment: badge and title, reasoning, the fix as a GitHub
` ```suggestion ` block when the reviewer gives a `suggestion` (the replacement for that line), the
reproduction in `<details>`, and the accept command or fingerprint. The findings table is capped at
25 rows and the riskiest places at 10; collapsed sections are added while they fit, as above.

## Feedback

A person with write access overrides findings for one head with `/tolva accept` or `/tolva reject`
([overrides](../../interfaces/verdicts.md#overrides)); the override and its reason go to the run log. Overrides are the main input for tuning selection and policy and
for deciding whether a kind of change can move to a higher trust level.
