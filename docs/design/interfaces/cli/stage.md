# `stage` commands

Each command moves one idea or pull request one step through a [stage](../../stages/README.md).
All have scope `forge`, support `--dry-run`, and exit with 3 when they stop to wait. `verify`,
`review`, `decide`, `land`, and `revise` make every change through the [writer](../../structure/writes.md):
their `effects` are its write outcomes, one `write` run log event each, and on `--dry-run` each
write is checked against the forge and shown with `applied: false`.

Commands that judge or act on a pull request (`verify`, `review`, `land`, `revise`) read
`.tolva/config.yml` from the pull request's base branch, never from the working tree, so a pull
request cannot change the policy it is judged by; an invalid base config is an error. `improve`,
`learn`, `release`, and `decide` read it from the default branch the same way, so the plugins and opt-ins they
run are merged ones ([Trust](../modules.md#trust)).

An open issue or pull request labeled `tolva:hold` stops the commands that change code or merge
(`land`, `revise`, `improve`, `learn`, `release`, `build --implement`): they exit with 3 and say which issue holds the repository.
`verify` and `review` keep reporting, so the owner still sees the state of every pull request.

## `stage:build [idea]` (alias `build`)

Runs [Build](../../stages/build/README.md) on the open ideas, or on the one named.

```
tolva build [idea] [--implement] [--dry-run]
```

Without `--implement`, each idea takes its next step, one idea at a time:

| Idea labeled          | Step                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tolva:discussing`    | Applies the owners' [`spec`](../decisions.md#topics) answers, then takes the discussion round due (one `build-round` call; at most three per run) |
| `tolva:spec-approved` | Proposes the approved spec's claims as `goal` features in one pull request, or follows that pull request                                          |
| `tolva:features-goal` | Plans the idea (one `plan-spec` call, checked by code) and opens one `tolva:planned` issue per item                                               |

The discussion, labels, and issue bodies are described in
[issues](../../structure/issues.md#discussion). Model calls run under the `agents.budget` budgets
([budgets](../../structure/llm.md#budgets)); a spent daily budget defers the idea.

With `--implement`, it implements the oldest ready `tolva:planned` issue (only the named idea's,
when one is named), one per run, while fewer than `build.wip` (default 1) implementation pull
requests are open. The issue is [classified](../../work/classification.md) into a work type, its
recipe runs in a worktree of the default branch head ([built-in recipes](../../work/recipes.md#built-in-recipes)),
and a passing change within the issue's diff budget becomes a pull request with origin `build`.
Build binds only the `implement-plan` and `reproduce-bug` task kinds, so a work type whose recipe
names another agent task kind is passed over. The recipe's [evidence](../../work/evidence.md) goes
into the pull request body and is recorded as `recipe/result`. Claim cases are not run locally:
Verify runs them on the pull request. On `--dry-run` the pull request is planned without calling the
agent.

`result`: `{ base, ideas[] }`, each idea with `outcome` `round` (with `round`, `questions`, and the
`spec` revision drafted), `approved`, `parked`, or `dropped` (with `by` and `spec`),
`features-proposed` or `features-merged` (with `pull`), `plan-opened` or `plan-partial` (with the
`issues` open so far), `planned` (on `--dry-run`), `waiting` (no round due, or a feature pull
request open or declined), `deferred`, `skipped` (a blocked or declined round or plan, an approved
draft that no longer matches its revision or adds nothing, or a plan that does not hold or was
edited), or `failed`, and a `reason`. `effects`: the `discussion-summary` and `comment` writes, the
answer's `label` or `issue-close` and `comment`, the feature step's `push`, `pull-request`, `label`,
and `comment`, or the plan's `discussion-summary`, `issue-create` and `issue-update`, `label`, and
`comment`.

With `--implement`, `result` is `{ base, ideas: [], implemented[] }`, each planned issue with
`issue`, `idea`, `key`, and `outcome` `opened` (with `pull` and `url`), `planned` (on `--dry-run`),
`replan` (over the diff budget), `blocked`, `declined`, `rejected` (the checks or a gate failed),
`refused` (the change weakens tests), `failed`, `held` or `stale` (the proposal's writes),
`waiting` (WIP is full), `deferred` (one implementation per run, or the budget), or `skipped`
(tried before), with a `reason`, and the `workType` and `recipe` of an issue that was classified.
`effects`: the `push`, `pull-request`, and `comment` writes, or the replan's `comment`, `label`, and
`discussion-summary` writes. The classification is recorded as `work/classified`, and the agent
calls as `agent/task` and `agent/report` on the issue.

Exit codes: 0; with `--implement`, 3 while the repository is held.

## `stage:improve` (alias `improve`)

Runs one [Improve](../../stages/improve/README.md) pass on a worktree of the default branch: pick
one rule's signals, fix them, re-check that they are gone, guard behavior, then push
`tolva/improve/<rule>` and open a pull request.

```
tolva improve [--dry-run]
```

Deterministic signals are fixed as `quality:fix` fixes them. A rule with only `fixable: agent`
signals runs the built-in `improve-fix` recipe of the `signal-fix` work type (one `fix-signals`
[task](../agent-contract.md#task)), with that work type's settings
([`recipes.signal-fix`](../../work/configuration.md): agent, guidance, attempts, budget); without an
agent such rules are skipped. Selection reads `improve.wip` (default 2), `improve.budgets.<module>`
(default 1), `improve.cooldownDays` (default 30), `improve.ignore`, and `scheduler.rank.improve`
([bounded judgment](../../structure/scheduler.md#bounded-judgment)). The recipe's
[evidence](../../work/evidence.md) goes into the pull request body when it proved more than the
edit, and is recorded as `recipe/result`.

`result`: the `rule`, `branch`, `fixer`, `signals` (fingerprints), and Improve's `score` of the
chosen candidate, with `outcome` `opened` (and the pull request `url`), `planned` (on `--dry-run`),
`idle`, `unfixed`, `refused`, `blocked`, `declined`, `held`, or `stale` (the branch moved before the
push), and a `detail`. `effects`: the `push` and `pull-request` [writes](../../structure/writes.md),
made as the forge credential.

Exit codes: 0 for `opened`, `planned`, and `idle`; 3 for `held` and `stale`; 1 otherwise.

## `stage:learn`

Compiles improvement pull requests closed without merging, since the last learn pull request, into
`improve.ignore` entries: the fingerprints of a rule declined once, or the whole rule once it is
declined twice. It adds the fingerprints of the candidates Improve's fix agent `declined` since then
(the `improve/declined` events of the run log), each with the agent's reason: those it asked to
suppress, else every one it was given ([declined candidates](../../stages/improve/README.md#declined-candidates)).
It proposes them on `tolva/learn/improve` as a pull request to `.tolva/config.yml`, and waits
while that pull request is open. The entries are inserted as text at the end of `improve.ignore`
(or of `improve`), so every other line, comment, and line break of the file stays as it was; only a
file it cannot insert into (such as a flow-style `improve: {…}`) is written again, with no line
folded. The pull request has origin `learn`: tolva's own, so Revise brings the base in and resolves
its conflicts ([Learn's config change](../../stages/revise.md#learns-config-change-on-a-new-base)),
and Land settles a decision on it by the `owned` policy; a land rule must still allow the merge.

```
tolva stage:learn [--dry-run]
```

`result`: `outcome` `opened`, `planned`, `idle`, or, exiting 3, `held`, `stale`, or `refused` (the
writer's), a `detail`, the `entries`, and the pull request `url`. `effects`: the `push` and
`pull-request` writes.

## `stage:release` (alias `release`)

Runs the [Release](../../stages/release.md) stage once. When a merged release candidate's tag is
missing, it tags the merge commit and publishes the forge release with the version's notes from the
merged changelog (one `release` write). Otherwise, unless a candidate is open, nothing was merged
since the last release tag, or the default branch is red, it proposes the next candidate on
`tolva/release/next`: the version from the changes since the tag (or `--version`), the notes (one
bounded `draft-release-notes` call writes their prose), the root manifests bumped through the
ecosystems' `release.bump`, and the changelog. It reads `release:` from the default branch for the
tag prefix, the changelog path, and the finding kinds that make a release major; the thresholds are
the daemon's `release` loop's, not this command's.

```
tolva stage:release [--version <x.y.z>] [--dry-run]
```

`result`: `outcome` `published`, `opened`, `planned`, `idle`, or, exiting 3, `waiting` (the default
branch is red), `held`, `stale`, or `refused` (a last tag that is not semver; pass `--version`), a
`detail`, the `version`, and the release or pull request `url`. `effects`: the `release` write, or
the `push` and `pull-request` writes.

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
The pull request is [classified](../../work/classification.md#pull-requests) into a work type first
(no `classify-work` call under `--ci`), recorded as `work/classified` once per head, shown in the
report under the head, and its settings pick the `judge-case` agent, guidance, and cost cap.

```
tolva verify <pr> [--artifacts <dir>] [--bundle <dir>] [--base-wait <s>] [--wait <s>] [--dry-run]
tolva verify --ci [--artifacts <dir>] [--bundle <dir>] [--base-wait <s>]
```

Without `--artifacts`, the head's CI artifacts are downloaded from the forge. `--bundle <dir>` judges
from the head's [measurement bundle](../ci-contract.md#consuming-a-bundle) (refusing one of another
commit): its artifacts and tool runs replace measuring the head. The base comes from the
`tolva-measure` bundle the merge base's CI uploaded when there is one (its coverage, tests, SARIF, and
SBOM included), else it is measured in the same
job and the head's bundle serves only as a cache, so both sides see the same tools. When the bundle
is missing while a CI run of the merge base is unfinished (a pull request verified right after a
merge), Verify waits for it, polling every 15 seconds, up to `--base-wait <s>` (default 600); 0 does
not wait. The indicator section of the report says which source the base's artifact indicators came
from (the recorded bundle, at once or after how long a wait) or why they are unmeasured (no
`--bundle`, no bundle recorded, or the base's run outlasted the wait), and `result.baseline` carries
the same (`source` `bundle` or `none`, the `reason`, and `waited` seconds). `--wait <s>` waits up to that many seconds (default 0), polling every 15, for the head's other
checks to finish before judging.

`result`: the pull request `number`, `repo`, `head`, `base`, `origin`, the `policy` branch it was
judged by, `outcome` (the `verdict` `pass`, `fail`, `pending`, or `needs-decision`, every finding
with its effect, the CI checks, and the indicators), `quality` (the `quality:check --diff` report),
`checks`, `change`, the `overrides` that applied, the `ignoredAnswers`, `typed` (the work type's
classification and its `recipe`), and `recipe` (the latest recorded `recipe/result` of a pull
request tolva opened, and its commit; on a later head, the gates run again there with
`runtime.local: true` and outside `--ci`, or `notRerun` with why not;
[evidence](../../work/evidence.md#verify-report)). `effects`: the
`tolva/verify` check run bound to the head and the report comment; under `--ci` a write that fails
is reported in its effect instead of failing the command.

Exit codes: 0 for `pass`, 1 for `fail`, 3 for `pending` and `needs-decision` (0 for
`needs-decision` under `--ci`: the pending status carries the decision).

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

The pull request's [work type](../../work/classification.md#pull-requests), classified as Verify
classifies it, configures the review: a `panel` in its `attempts.review` (else `attempts.refute`)
reviews with those members, `agents.review` / `agents.dependency-review` and `agents.refute` pick
the reviewer and refuter, its guidance is every review and refute task's work-type layer, and its
`budget` caps each call's cost and the panel's extra rounds. The review body says the type and that
`/tolva type <work-type>` on the pull request changes it.

Dependabot and Renovate pull requests get a **dependency review** instead: the registered
readers find the updated packages (npm, PyPI, crates.io, Go modules, RubyGems, Packagist, NuGet, Maven
Central, sbt, SwiftPM, pub.dev, hex.pm, vcpkg, ConanCenter, git submodules), Docker base and compose
images, and GitHub Actions from the manifest, lockfile, Dockerfile, compose, and workflow diffs; tolva
gathers the diff between the published versions (`npm diff`, the two registry or source archives, the
two images' configs from the registry API, or the action's tags), new install-time code and
dependencies, and the places this repository uses them, and asks the agent whether the update
breaks that usage or adds anything suspicious (the `dependency-review` task, whose
`upstream` reading is shown under the updates table). New install hooks, `.pth` files, build
scripts, native extensions, Composer plugins, MSBuild targets, analyzers, annotation processors,
SwiftPM plugins and binary targets, Dart build hooks, native builds in Hex packages, and archives
whose digest differs from the registry's are findings without refutation.

```
tolva review <pr> [--force] [--dry-run]
```

`result`: the pull request `number`, `head`, `verdict` (`pass`, `fail`, `skipped`, `waiting`, or
`needs-decision`), a `reason` and `detail`, tolva's own review `outcome` and the `external`
reviewers' outcomes, the posted review's `url`, the `patchId`, the `overrides` that applied, and
`typed` (the work type and its recipe). `effects`: the `tolva/review` check run or status, and the
pull request review.

Exit codes: 0 for `pass` and `skipped`, 1 for `fail`, 3 for `waiting` and `needs-decision`.

## `stage:revise <pr>`

Repairs a pull request tolva did not produce after it failed Verify, as [Revise](../../stages/revise.md)
describes: where `revise.push` lets tolva push to the branch, deterministic repairs (`revise.fix`)
and then an agent (`repair-tests` for failing checks, given their CI job logs, the fixes' output
and diff, and the `revise.test` output; `resolve-conflicts` for source conflicts)
within `revise.attempts`; elsewhere it asks the update bot that owns a conflicting pull request to
rebase. Past the attempt limit it escalates. A `blocked` agent labels the pull request
`tolva:needs-human` and comments with its blockers, which stops Revise on that head without counting
as an attempt; a `declined` one stops with its reason.

```
tolva stage:revise <pr> [--dry-run]
```

`result`: `{ number, head, repair, reason, checks?, logs? }`, `repair` being `none`, `push`,
`comment` or `body` (a rebase request), or `escalate`; `checks` names the failing checks a fix was
prepared for and `logs` the checks whose CI job logs the agent was given (never the log text). `effects`: the push and its comment, the rebase request, or the
escalation's writes.

Exit codes: 0 when there is nothing to repair; 3 after a repair (the new head waits for Verify),
while the repository is held, or when the head moved.

## `stage:land <pr>` (alias `land`)

Brings the base into a verified pull request and merges it, one merge per repository at a time
([Land](../../stages/land.md)).

```
tolva land <pr> [--dry-run]
```

`result`: the pull request `number`, `head`, the land `rule` that allows it (or `null`), and `step`:
its `state` (`draft`, `manual`, `unverified`, `pending`, `queued`, `updating`, `conflict`,
`blocked`, `merging`, `deciding`, `held`, `merged`, `rejected`, `settled`, or `closed`), the
`action` it takes (`update`, `merge`, `escalate`, which labels the pull request
`tolva:needs-human`, or `close`, for tolva's own change `tolva/verify`
[rejected](../../stages/land.md#rejected-changes) or its `owned` policy
[settled](../../stages/land.md#owned-decisions)), and the
`reason`;
`merged` or `error` once a merge was tried. `effects`: base updates, regenerated files, the merge, labels.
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

Exit codes: 0 once merged, 1 when the merge failed, 3 otherwise.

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
