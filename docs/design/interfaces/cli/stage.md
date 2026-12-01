# `stage` commands

Each command moves one idea or pull request one step through a [stage](../../stages/README.md).
All have scope `forge`, support `--dry-run`, and exit with 3 when they stop to wait. `verify`,
`review`, `decide`, `land`, and `revise` make every change through the [writer](../../structure/writes.md):
their `effects` are its write outcomes, one `write` run log event each, and on `--dry-run` each
write is checked against the forge and shown with `applied: false`.

Commands that judge or act on a pull request (`verify`, `review`, `land`, `revise`) read
`.tolva/config.yml` from the pull request's base branch, never from the working tree, so a pull
request cannot change the policy it is judged by; an invalid base config is an error. `improve`,
`learn`, and `decide` read it from the default branch the same way, so the plugins and opt-ins they
run are merged ones ([Trust](../modules.md#trust)).

An open issue or pull request labeled `tolva:hold` stops the commands that change code or merge
(`land`, `revise`, `improve`, `learn`, `build --implement`): they exit with 3 and say which issue holds the repository.
`verify` and `review` keep reporting, so the owner still sees the state of every pull request.

## `stage:build [idea]` (alias `build`)

Takes the next round of the planning discussion on each open `tolva:discussing` idea (or only the
one named) that is neither parked nor approved, at most three rounds per run, one idea at a time
([issues](../../structure/issues.md#discussion)). For each idea it first applies the owners'
[`spec`](../decisions.md#topics) answers written since tolva's latest comment: `drop` closes the
idea, `park` swaps `tolva:discussing` for `tolva:parked`, and `approve` (only while the body records
a spec draft) labels it `tolva:spec-approved`; each then comments who chose what. Otherwise, when a
round is due (none yet, or someone with write access commented since tolva's latest comment), it
assembles the context from the default branch and the issue, makes one `build-round` call under the
`agents.budget` budgets (work `build`; a spent daily budget defers the idea), writes the running
summary into the issue body (decisions made, open questions, the spec draft and its revision), and
posts one round comment with the questions, `/tolva choose <n><letter>` per option, and the `spec`
commands. Every write goes through the writer; on `--dry-run` they are planned with
`applied: false`.

Each open `tolva:spec-approved` idea without `tolva:features-goal` then takes its next feature
step, read from the pull requests of its branch `tolva/build/features-<idea>`:

- none yet: the spec draft is read back from the running summary, and only when it digests to the
  approved revision, a commit on the default branch (as the forge's identity) adds its acceptance
  claims to `.tolva/features/*`: a new feature id becomes `<id>.md` with status `goal`, an existing
  feature gains the claims it lacks. A `goal` or `invariant` one keeps its status (one that already
  has them all is left alone), and for an `invariant` one the body says the new claims are enforced
  once merged, since claims have no status of their own; a `proposed` or `retired` one becomes
  `goal`. The writer pushes the branch and opens a pull request whose
  body renders the spec and the features it touches and ends with `Refs #<idea>`; the idea is then
  labeled `tolva:features-proposed`. Merging the pull request is the owners' approval of those
  features ([`feature:propose`](feature.md#featurepropose-id) describes the same approval).
- open: it is labeled when the label is missing, and otherwise waits.
- merged: the label becomes `tolva:features-goal`, and a comment on the idea says the goal features
  are in and planning comes next.
- closed unmerged: it waits while the idea is labeled; removing `tolva:features-proposed` proposes
  again.

Each open `tolva:features-goal` idea without `tolva:planned` is then planned
([issues](../../structure/issues.md#discussion)):

- no plan in the running summary yet: the approved spec is read back as above, and one `plan-spec`
  call (under the same budgets) gets the spec, the goal features with their claims on the default
  branch, the files the discussion names, the registered work types, and the earlier items of a
  plan made before (merged, or over budget). Each item carries a work type and a diff budget. A
  plan that repeats a key, depends on a later item or one outside it, names a claim the spec lacks
  or leaves one of its claims to no item, names an unregistered work type, budgets over the cap,
  or reuses an earlier item's key is skipped; otherwise it is written into the running summary,
  its digest in the discussion marker (`plan=`), before any issue is opened.
- a plan recorded: read back only when it digests to the marker (an edited plan is skipped), with
  no model call.

Then each item, in plan order, gets its `tolva:planned` issue (fingerprint `plan/<idea>/<key>`,
body with the claims to make pass, the issues it depends on, and `Refs #<idea>`) through the
writer: an open one is refreshed, a closed one is left alone, and a create past the writer's issue
limit waits for a later run. The summary's plan then links each issue; once every item has one, the
idea is labeled `tolva:planned`, a comment lists the issues, and an open issue of an earlier plan
the new one dropped is commented on and closed.

The daemon's `build` loop counts these steps along with the rounds due, and every goal idea not yet
planned.

With `--implement`, `stage:build` does only the implement step (the named idea's planned issues
only, when one is named), and stops with 3 while the repository is held. An open `tolva:planned`
issue is ready when every issue its **Depends on** list names is closed and its branch
`tolva/build/<idea>-<key>` never had a pull request (one closed unmerged is not proposed again),
unless its idea has an open `tolva:replan` issue.
While fewer than `build.wip` (default 1) pull requests from implementation branches are open, the
oldest ready issue is taken up, one per run; one tried before at the same issue text and default
branch head is skipped (a blocked or declined try, until the issue text changes), and a spent
`agents.budget` daily budget (work `build-implement`) defers it. The issue is then
[classified](../../structure/recipes.md#classification) (a `/tolva type` answer on it, the rules
over its labels and named files, its plan's type, one `classify-work` call for its text, or
`feature-slice`; recorded as `work/classified`), and its work type's recipe runs in a worktree of
the default branch head with the work type's guidance in every task: for `implement`, one
`implement-plan` [edit](../agent-contract.md#enforcement) gets the issue's text and
claims, the idea's approved spec, the goal features its claims belong to with their claims on the
default branch, and the files the issue names. After each `done` or `partial` reply the checks
require a change, refuse one that weakens tests, and run `revise.test` when set; what is left goes
back to the same session while rounds remain; `bugfix` and `refactor` add their reproduction and
gates ([recipes](../../structure/recipes.md#built-in-recipes)). Claim cases are not run locally:
Verify runs them on the pull request. A passing change that changed more product lines than the
issue's diff budget opens nothing: the issue is commented on and labeled `tolva:replan`, and the
idea loses its plan and `tolva:planned`, so it is planned again. Otherwise it is committed on the branch as the forge's identity and the writer
pushes it and opens a pull request (origin `build`) titled after the issue, whose body lists each
claim with the agent's evidence and its claim case if one exists, how it was checked, the agent's
notes (changes against the diff, follow-ups), the work type with why and how to change it, and
`Closes #<issue>` and `Refs #<idea>`; the agent's
`comment` intents go on the pull request. A blocked agent's summary and blockers are commented on
the planned issue; a declined, failed, or rejected call is only recorded (`agent/task` and
`agent/report` on the issue, stage `build-implement`). On `--dry-run` the pull request is planned
without calling the agent.

`result`: `{ base, ideas[] }`, each idea with `outcome` `round` (with `round`, `questions`, and the
`spec` revision drafted), `approved`, `parked`, or `dropped` (with `by` and `spec`),
`features-proposed` or `features-merged` (with `pull`), `plan-opened` or `plan-partial` (with the
`issues` open so far), `planned` (on `--dry-run`), `waiting` (no
round due, or a feature pull request open or declined), `deferred`, `skipped` (a blocked or
declined round or plan, an approved draft that no longer matches its revision or adds nothing, or a
plan that does not hold or was edited), or `failed`, and a `reason`. `effects`: the `discussion-summary` and `comment` writes, the answer's
`label` or `issue-close` and `comment`, the feature step's `push`, `pull-request`, `label`, and
`comment`, or the plan's `discussion-summary`, `issue-create` and `issue-update`, `label`, and
`comment`.

With `--implement`, `result` is `{ base, ideas: [], implemented[] }`, each planned issue with
`issue`, `idea`, `key`, and `outcome` `opened` (with `pull` and `url`), `planned` (on `--dry-run`),
`replan` (over the diff budget), `blocked`, `declined`, `rejected` (the checks or a gate failed), `refused` (the change weakens tests),
`failed`, `held` or `stale` (the proposal's writes), `waiting` (WIP is full), `deferred` (one
implementation per run, or the budget), or `skipped` (tried before), with a `reason`, and the
`workType` and `recipe` of an issue that was classified; `held` when the repository is. `effects`:
the `push`, `pull-request`, and `comment` writes, or the replan's `comment`, `label`, and
`discussion-summary` writes.

## `stage:improve` (alias `improve`)

Runs one Improve pass on a worktree of the default branch: `quality:check`, pick one rule's
signals, fix them, re-check that they are gone, then push `tolva/improve/<rule>` and open a pull
request.

Deterministic signals are fixed with `quality:fix`, and changes to test files are refused. A rule
with only `fixable: agent` signals is handed to an agent in write mode, up to five signals at a time
(or the rule's `agentFix.batch`), with the rule's `brief`, as a `fix-signals`
[task](../agent-contract.md#task); its change is refused when it weakens tests or, for a rule with
`agentFix.changes: tests`, touches anything but test files, and kept only when at least one signal
is gone (or improved, per the rule) and `revise.test`, if set, passes. A rule that reads a CI
artifact is agent-fixed only when it can re-measure it ([agent briefs](../modules.md#agent-briefs)):
the base head's artifact gives the signals, and the re-check runs the ecosystem's coverage command in
the worktree in place of `revise.test`, or, without one, accepts a test-only change on `revise.test`
and says in the body that coverage was not re-measured. A `partial` reply, or a `done` one the checks fail, is asked again in the same session with
the findings that are left while rounds remain. A `blocked` or `declined` agent stops the pass. The
pull request body carries the agent's summary, its changes and where they differ from the diff,
and its proposed follow-ups; its `comment` intents go on the pull request. Without an agent on the
PATH, such rules are skipped.

Before pushing, the fixed commit faces the base branch's differential checks selected for `improve`
([behavior guard](../../stages/verify/runtime.md#improves-behavior-guard)): an output that differs
from the base refuses the fix, and the pull request body says whether they matched or were skipped.

Selection skips rules with an open improvement branch and rules whose improvement was closed
unmerged within `improve.cooldownDays` (default 30), and opens nothing once `improve.wip` (default 2)
improvement pull requests are open, nor more than `improve.budgets.<module>` (default 1) for one
module. Among the rest it prefers indicator status (breach, near, dip,
ok), then the aspect weight, then signal severity, deterministic over agent fixes, and count. With
`scheduler.rank.improve`, the candidates tied on status and weight at the top (up to
`scheduler.rank.max`) are ordered by a recorded `rank` result, asked for once per input
([bounded judgment](../../structure/scheduler.md#bounded-judgment)).

`result`: the rule, branch, fingerprints, and Improve's `score` of the chosen candidate, with `outcome` `opened` (and the pull request URL),
`planned` (on `--dry-run`), `idle` (and why), `unfixed`, `refused`, `blocked` (with the agent's
summary and blockers), `declined` (with its reason), or, exiting 3, `held` or `stale` (the branch
moved before the push). `effects`: the `push` and `pull-request`
[writes](../../structure/writes.md), made as the forge credential.

Rules and fingerprints listed under `improve.ignore` in `.tolva/config.yml` are never selected.

## `stage:learn`

Compiles improvement pull requests closed without merging, since the last learn pull request, into
`improve.ignore` entries: the fingerprints of a rule declined once, or the whole rule once it is
declined twice. It proposes them on `tolva/learn/improve` as a pull request to `.tolva/config.yml`,
keeping the file's comments, and waits while that pull request is open.

`result`: `outcome` `opened`, `planned`, `idle`, or, exiting 3, `held` or `stale`, the entries, and
the pull request URL. `effects`: the `push` and `pull-request` writes.

## `stage:verify <pr>` (alias `verify`)

Judges the pull request head and posts the report. With `--ci` it runs as the gate inside a
repository's CI: the pull request comes from the event, reports from `--artifacts <dir>`, CI
results are left to the checks themselves, and the report also goes to the job summary. Head and
base are measured with [local tools](../modules.md#local-tools) at each revision; under `--ci` they
come from the PATH only, unless the owner config sets `tools.fetchInCi`. The base branch's
[claim cases](../../stages/verify/runtime.md#claim-cases),
[smoke checks](../../stages/verify/runtime.md#smoke-run), and
[differential checks](../../stages/verify/runtime.md#differential-testing) run against the head
(and the base) under `--ci`, and
locally only when the owner config sets `runtime.local: true`; smoke and differential checks only
for the [changes](../../stages/verify/runtime.md#selection-by-origin) they are selected for.
The pull request is [classified](../../structure/recipes.md#pull-requests) into a work type first
(no `classify-work` call under `--ci`), recorded as `work/classified` once per head, shown in the
report under the head, and its settings pick the `judge-case` agent, guidance, and cost cap.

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
`tolva/review` check run, or a status with a user token (`success`, `failure` for confirmed medium
or high findings, `error` when the agents fail) and a pull request review: findings on added lines as line comments, the rest, the
summary, the risk, and usage in its body. Budget: `agents.budget` ([budgets](../../structure/llm.md#budgets)); a day's spent budget skips it.
The review and each refutation are [agent tasks](../agent-contract.md) (`review`, `refute`); a
reviewer that reports itself `blocked` or `declined` gives no findings, and the review is
unavailable (`review/unavailable`) with its summary and blockers as the reason, like a runner
failure. A `partial` review keeps the findings it reported.

`review.code` lists the code reviewers (default `[tolva]`); `coderabbit` reads CodeRabbit instead of
running an agent. tolva waits (exit 3) until CodeRabbit's check run finishes on the head, reports a
skipped or rate-limited run as `error`, and takes CodeRabbit's inline comments that are neither outdated
nor resolved as findings, by their Critical, Major (high), Minor (medium), or Trivial (low) label. `tolva/review`
combines all reviewers; tolva posts a review only with its own findings, since CodeRabbit already
commented. With `review.refuteExternal: true`, tolva's refuter checks external findings first and
drops the ones it disproves; findings it cannot check stay.

The pull request's [work type](../../structure/recipes.md#pull-requests), classified as Verify
classifies it, configures the review: a `panel` in its `attempts.review` (else `attempts.refute`)
reviews with those members, `agents.review` / `agents.dependency-review` and `agents.refute` pick
the reviewer and refuter, its guidance is every review and refute task's work-type layer, and its
`budget` caps each call's cost and the panel's extra rounds. The review body says the type and that
`/tolva type <work-type>` on the pull request changes it.

Dependabot and Renovate pull requests get a **dependency review** instead: the registered
readers find the updated packages (npm, PyPI, crates.io, Go modules, RubyGems, Packagist, NuGet, Maven
Central), Docker base and compose images,
and GitHub Actions from the manifest, lockfile, Dockerfile, compose, and workflow diffs; tolva gathers the
diff between the published versions (`npm diff`, the two registry archives, the two images'
configs from the registry API, or the action's tags), new install-time code and
dependencies, and the places this repository uses them, and asks the agent whether the update
breaks that usage or adds anything suspicious (the `dependency-review` task, whose
`upstream` reading is shown under the updates table). New install hooks, `.pth` files, build
scripts, native extensions, Composer plugins, MSBuild targets, analyzers, and annotation processors
are findings without refutation.

## `stage:revise <pr>`

Repairs a pull request tolva did not produce after it failed Verify: deterministic repairs first,
then an agent, within the attempt limit. Failing tests go to the agent as a `repair-tests` task and
source conflicts as `resolve-conflicts`; the tests, the test-weakening check, and leftover conflict
markers decide, and what they leave goes back to the same session while rounds remain. The revise
comment carries the agent's summary, changes, where they differ from the diff, and its proposed
follow-ups; its `comment` intents are posted as comments. A `blocked` agent labels the pull request
`tolva:needs-human` and comments with its blockers under a blocked marker, which stops Revise on that
head without counting as an attempt; a `declined` one stops with its reason.

`result`: failure causes, repairs made, attempt count. `effects`: pushes or a replacement pull
request, a comment.

## `stage:land <pr>` (alias `land`)

Brings the base into a verified pull request and merges it, one merge per repository at a time.

`result`: the state transition (`verified` → `queued` → `updating` → `merging` → `merged`, or
`needs-human`) and what it waits for. `effects`: base updates, regenerated files, the merge, labels.
Each state between passes shows as one progress label (`tolva:queued`, `tolva:updating`,
`tolva:merging`), removed once the pull request is merged or closed
([Land labels](../../stages/land.md#labels)).

A behind pull request is updated only at the head of its repository's merge train; the others report
`queued` with "waiting in the merge train behind #N" and `ahead: N` in the result
([land serialization](../../structure/scheduler.md#land-serialization)).
The train holds the other open pull requests a land rule allows that are verified or being verified
again (`tolva/verify` pending, or CI still running before it reports), and none that conflict, are
blocked without running checks, or wait on a decision or a failed review; it is ordered by the
scheduler's order (merges, then updates, oldest first). One being verified again on the current
base is in flight and ranks as a merge, so an older pull request that becomes eligible meanwhile
waits behind it rather than being updated too.

Each run is one [reconcile](../../structure/reconcile.md) pass: it reads the pull request, decides at most one
action (update the base, merge, escalate, or set the progress label) with a pure function, re-reads the head and base, and
drops the action if either moved. `result.pass` carries the snapshot digest and the outcome
(`none`, `planned`, `stale`, `applied`).

Land merges only when `tolva/verify` passed and `tolva/review`, if present, passed too. It waits
(`deciding`) while either says it needs a decision, and while a review is running or failed
([verdicts](../verdicts.md)).

## `stage:decide <pr|issue> <verb> [argument] [reason…]` (alias `decide`)

Answers an open [decision](../decisions.md#channels) from the terminal. On a pull request the
decision is the verdict on its head; on an issue it is the decision named by the issue's
`decision/<topic>/<id>` fingerprint, or, on a `tolva:idea` issue without one, the `idea` decision
while the idea is triaged and not `tolva:discussing`. Any other issue is refused. A verb that is not an
option of that topic is refused before anything is posted.

The `/tolva <verb> …` line is posted as a comment with the person's own credential, which the forge
plugin resolves through `personCredential` (for `github`: `GH_TOKEN`, `GITHUB_TOKEN`, or
`gh auth token`). The App is never used, so the command refuses when only an App is configured. The
comments are then read back and judged as reconcile judges them.

`result`: the topic, the posted command and its URL, `outcome` (the answer counted, or was ignored
and why), and `resolution` (`answered` with the chosen answers, `open`, `defaulted`, or
`superseded`). `effects`: one `answer`. Exit 0 when the answer counted, 1 when it was ignored, 3
when it was not read back yet. `--dry-run` prints the command without posting it.
