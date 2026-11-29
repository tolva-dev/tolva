# Report

When a person must review, their attention is the scarcest resource in the system. The report
exists to spend as little of it as possible while letting them trust the outcome.

## Shape

One comment per pull request, updated in place for each head:

1. **Verdict**: pass, fail, or needs a decision, for head `abc1234` ([verdicts](../../interfaces/verdicts.md)).
2. **What changed**: the change summary in a few sentences, and its origin (spec, signal, author).
3. **Look here first**: the riskiest parts, each with `path:line` and why it matters.
4. **Evidence**: one line per method with result and link; runtime cases as a table with commands
   to rerun them; model findings that survived verification.
5. **Skipped**: methods not run and why (not applicable, unavailable, over budget).
6. **Decision needed**: when escalated, the exact question and the options.

## Rules

- Order findings by effect: what blocks, then what needs a decision, then information, collapsed.
- Lead with what needs a person; collapse everything that passed.
- Every claim links to evidence a person can open or rerun.
- Never repeat the diff; point into it.
- When nothing needs a person, the report says so in one line.

## Feedback

A person with write access overrides findings for one head with `/tolva accept` or `/tolva reject`
([overrides](../../interfaces/verdicts.md#overrides)); the override and its reason go to the run log. Overrides are the main input for tuning selection and policy and
for deciding whether a kind of change can move to a higher trust level.
