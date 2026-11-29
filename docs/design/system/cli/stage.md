# `stage` commands

Each command moves one idea or pull request one step through a [stage](../../stages/README.md).
All have scope `github`, support `--dry-run`, and exit with 3 when they stop to wait.

## `stage:build <idea>` (alias `build`)

Takes the next round of a planning discussion: research, options, questions, or a spec draft.

`result`: discussion state, what this round produced, decisions and open questions so far, and the
feature changes in the current spec draft. `effects`: a comment; a `feature:propose` pull request
once the spec is approved.

## `stage:improve` (alias `improve`)

Runs one Improve pass on a worktree of the default branch: `quality:check`, pick one rule's
deterministic signals, `quality:fix` them, re-check that they are gone, refuse changes to test files,
then push `tolva/improve/<rule>` and open a pull request.

Selection skips rules with an open improvement branch and rules whose improvement was closed
unmerged within `improve.cooldownDays` (default 30), and opens nothing once `improve.wip` (default 2)
improvement pull requests are open. Among the rest it prefers indicator status (breach, near, dip,
ok), then the aspect weight, then signal severity and count.

`result`: the rule, branch, and fingerprints, with `outcome` `opened` (and the pull request URL),
`planned` (on `--dry-run`), `idle` (and why), `unfixed`, or `refused`.

## `stage:verify <pr>` (alias `verify`)

Judges the pull request head and posts the report. With `--ci` it runs as the gate inside a
repository's CI: the pull request comes from the event, reports from `--artifacts <dir>`, CI
results are left to the checks themselves, and the report also goes to the job summary.

```jsonc
{
  "head": "9a1b2c3",
  "verdict": "fail", // pass | fail | needs-human
  "checks": {
    "features": { "status": "pass", "goals": [{ "id": "order-cancel", "passing": 2, "total": 3 }] },
    "indicators": {
      "status": "fail",
      "breaches": [{ "id": "security/vulnerable-dependencies", "from": "ok", "to": "breach" }],
    },
    "transition": { "status": "pass", "findings": [] },
  },
  "methods": [
    { "id": "static/ci", "status": "pass" },
    { "id": "model/review", "status": "pass", "findings": [] },
    { "id": "runtime/behavior", "status": "skipped", "reason": "no app setup" },
  ],
  "lookHere": [{ "path": "Gemfile.lock", "line": 88, "why": "faraday 2.7.0 has a known CVE" }],
  "route": "revise", // on fail: build | improve | revise
}
```

`effects`: check runs bound to the head, the report comment.

## `stage:review <pr>` (alias `review`)

Reviews a pull request like an external reviewer, on the owner's machine. It runs only on heads
whose `tolva/verify` passed and that were not reviewed yet (`--force` overrides both), skips
documentation-only changes, and asks agents for a code review with a refutation pass. It posts a
`tolva/review` status (`success`, `failure` for confirmed medium or high findings, `error` when the
agents fail) and a pull request review: findings on added lines as line comments, the rest, the
summary, the risk, and usage in its body. Budget: `review.budgetMinutes` in `.tolva/config.yml`.

Dependabot and Renovate pull requests get a **dependency review** instead: tolva finds the
updated npm packages and GitHub Actions from the manifest and workflow diffs, gathers the diff
between the published npm versions (`npm diff`) or the action's tags, new install hooks and
dependencies, and the places this repository uses them, and asks the agent whether the update
breaks that usage or adds anything suspicious. New install hooks are findings without refutation.

## `stage:revise <pr>`

Repairs a pull request tolva did not produce after it failed Verify: deterministic repairs first,
then an agent, within the attempt limit.

`result`: failure causes, repairs made, attempt count. `effects`: pushes or a replacement pull
request, a comment.

## `stage:land <pr>` (alias `land`)

Brings the base into a verified pull request and merges it, one merge per repository at a time.

`result`: the state transition (`verified` → `updating` → `merging` → `merged`, or `needs-human`)
and what it waits for. `effects`: base updates, regenerated files, the merge, labels.
