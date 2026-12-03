# `feature` commands

Commands about [features](../../model/features.md) and their claims.

## `feature:list`

Scope `read`. Features by status. `--status goal|invariant|proposed|retired` filters.

```
tolva feature:list [--status goal|invariant|proposed|retired]
```

`result`: for each feature, id, title, status, and claims passing out of total from the latest
evidence on the default branch.

## `feature:show <id>`

Scope `read`. One feature with each claim, the evidence linked to it, and the latest result of that
evidence.

```
tolva feature:show <id>
```

## `feature:cases`

Scope `forge`. Drafts cases for the claims of `goal` and `invariant` features on the default branch
that no case names yet, into `.tolva/features/<id>.cases.yml` (appended after the cases already
there), and opens the result as a pull request from `tolva/claim-cases`. One `draft-claim-cases`
[agent task](../agent-contract.md) reads a worktree of the default branch; code keeps a case only
when it names an uncovered claim of its feature exactly and its command is one plain shell line off
the network ([drafted cases](../../stages/verify/runtime.md#drafted-cases)). Merging the pull
request is the owner's approval: verify runs cases from the base branch only. The call counts
against the `cases` work's daily budget (`agents.budget.daily.kinds.cases`) and is recorded as
`agent/task` and `agent/report` events.

```
tolva feature:cases [--pr <n>] [--dry-run]
```

`--pr <n>` derives the cases from that pull request's change: the agent reads a worktree of its head
with its diff attached, only the features the change touches are drafted, and the cases are still
proposed to the default branch, from `tolva/claim-cases-pr-<n>`, where they run against later heads
once merged. The daemon's `cases` loop runs it for each new head of an open pull request
([operate:daemon](operate.md#operatedaemon)). With `features.propose: true` on the default branch,
it also proposes `goal` claims, each with a case, for behavior the change adds that no claim states:
for an existing goal feature or a new feature file, never an invariant one, in the same pull request,
which Verify then holds for the owner's decision
([proposed claims](../../stages/verify/runtime.md#proposed-claims)).

Nothing is drafted for a branch while its pull request is open, nor for a feature another open
claim cases pull request tolva opened already covers: the run log's record of its `pull-open` write
names the features, and a pull request tolva did not open (or one from a fork) counts for nothing,
whatever its branch or body says. A
runner failure, a blocked or declined call, or a draft with no usable case proposes nothing and says
why.

`result`: the default branch, the pull request the cases were derived from and the head read, per feature the cases
file, the cases kept, and why each dropped one was dropped; with proposals, `proposed` (per feature
its file, whether it is new, and the claims) and `dropped` (each proposed claim left out, with why); the agent, its error or stop reason, and
the pull request. `effects`: commit, push, pull request; with `--dry-run` they are planned and
nothing is written.

## `feature:propose <id>`

Scope `forge`. Opens a pull request from `tolva/features/propose-<id>` that adds or changes
`.tolva/features/<id>.md`, committed on the default branch as the forge's identity and opened
through the writer. Merging it is the owner's approval, so the feature is written as `goal`
directly: a new one with the claims given and `--title` (else a title read from the id), an
existing one gaining the claims it lacks. A `goal` or `invariant` feature keeps its status; an
`invariant` one's pull request says its new claims are enforced once merged
([claims have no status](../../model/features.md#lifecycle)). A `proposed` or `retired` one becomes
`goal`. A person uses it directly for a small, already clear feature.

```
tolva feature:propose <id> --claim "<claim>" [--claim "<claim>" ...] [--title "<title>"] [--dry-run]
```

At least one `--claim` is required; an approved feature that already has every claim given proposes
nothing and exits 2. Nothing is opened while a pull request from the branch is open.

At the end of a discussion, [`stage:build`](stage.md#stagebuild-idea-alias-build) opens the same
kind of pull request for the approved spec.

Pull requests from `tolva/features/*` have origin `build`, like Build's own: Verify leaves their
feature changes to the owner as `features/change-needs-owner` (`decide`), so they wait for a
decision instead of passing as a person's change.

`result`: the id, branch, default branch, the status once merged, the claims added, and the pull
request or why the writer did not open it (exit 3). `effects`: commit, push, pull request; with
`--dry-run` they are planned.

## `feature:retire <id>`

Scope `forge`. Opens a pull request from `tolva/features/retire-<id>` that marks a feature
`retired`. Its body gives `--reason`, the claims retired, and the evidence to delete with it once
merged: the tests naming the feature (`@feature <id>`) and its claim cases file. tolva deletes no
test itself; the owner removes them in the pull request or right after it. An unknown or already
retired feature exits 2.

```
tolva feature:retire <id> [--reason "<why>"] [--dry-run]
```

`result` and `effects`: as for `feature:propose`.

## `feature:promote`

Scope `forge`. Proposes each `goal` feature whose claims keep passing as `invariant`, one pull
request from `tolva/features/promote-<id>` each. A feature is ready when it parses cleanly and every
claim's newest `features.promoteAfter` results (default 3) on the default branch passed: the
head side of the repository-level `claim/result` events in the run log, which
`quality:record --runtime` records for each default-branch commit (verify records its results on
the pull request, which do not count). A claim with fewer results is not ready.

```
tolva feature:promote [--dry-run]
```

```yaml
# .tolva/config.yml on the default branch
features:
  promoteAfter: 5 # passing records in a row each claim needs
```

Nothing is proposed for a feature while its promotion pull request is open. When the owner closes
one unmerged, the feature stays `goal` and its claims need `promoteAfter` passing records recorded
after the close before it is proposed again. tolva never moves a feature back to `goal`. The
daemon's `promote` loop runs it once per sweep and after each merge to the default branch.

`result`: the default branch, `promoteAfter`, and per `goal` feature what happened: opened (with the
pull request), planned, open (waiting for the owner), waiting (how many claims passed), or deferred
(why the writer did not open it). `effects`: commit, push, pull request per feature.
