# M2 Verify

Judge any pull request head and explain the result. After M2, every pull request on the owner's
repositories can get a tolva report, even before tolva merges anything.

## Tasks

### Forge

- [x] `forge` package: pull requests, check runs and statuses (read), commit statuses, comments
- [x] Artifact downloads in `forge` (latest completed run of the head, zip read without dependencies)
- [ ] Labels in `forge` (moved to M3, which first uses them)
- [x] A `tolva/verify` commit status bound to the head SHA, and a report comment updated in place.
      Commit statuses instead of check runs: creating check runs needs a GitHub App, and tolva runs
      with the owner's token

### Agents

- [x] `agents` package: one interface over Claude Code and Codex with read-only tools, run in a
      temporary worktree of the head
- [x] Structured output parsing and timeouts
- [x] Usage accounting per call: tokens and cost summed per review and shown in the report
- [x] Reviewer and refuter from the owner's agent order, different agents when two are available
- [ ] Prefer a reviewer other than the agent that authored the change (moved to M4, which first
      authors changes)

### Methods

- [x] Static: CI results of the head, `check` against the merge base (new signals, new breaches),
      test tampering, diff budget by origin ([static.md](../design/stages/verify/static.md))
- [x] Static: patch coverage of added executable lines from the head's `tolva-coverage` artifact,
      failing below `verify.patchCoverage` in `.tolva/config.yml`
- [x] Model: code review, now `stage:review` (local, after the gate) (bugs, security, edge cases, changes the description does
      not mention); confirmed medium and high findings fail the verdict
- [x] Model: change summary, risk assessment with the riskiest places, and tests that do not assert
      the changed behavior, in the same review pass
      ([model.md](../design/stages/verify/model.md))
- [x] Finding verification: a refutation pass by a second agent; unreadable answers count as refuted
- [ ] Conversion of findings into tests where possible (moved to M3 Revise, which first writes code)
- [x] Review selection from change facts: skipped for documentation-only changes and dependency
      manifests ([selection.md](../design/stages/verify/selection.md))
- [x] Policy-driven review: `verify.review: auto | always | never` in `.tolva/config.yml`
- [x] Early stop: the review is skipped once CI, indicators, transition, or feature checks fail
- [x] `--wait <seconds>` polls until pending checks settle
- [x] tolva verifies its own pull requests after CI (`verify.yml`, `workflow_run`)
- [x] Per-change agent budget: `verify.budgetMinutes` (default 20) bounds every agent call;
      refutations that do not finish leave findings unverified, which never fail the verdict

### Model checks

- [x] Feature file format and claim parsing ([features.md](../design/model/features.md)), evidence
      from `@feature <id>` annotations, the `features` module, `feature:list`, `feature:show`, and
      feature counts in `repo:status`
- [x] Feature check in Verify: removed evidence of invariant features fails; feature changes are
      flagged for the owner and need a decision when the change is not a person's
      (`features/change-needs-owner`), except goal → invariant
- [x] Indicator breach check: drawdown and trend after the change, against default-branch history
- [x] Transition checks separated from state checks in the verdict and the report
- [x] `tolva init --draft`: an agent drafts the purpose and the features (all `proposed`) for the
      owner to correct; templates are used when the draft fails

### Report and command

- [x] Report rendering per [report.md](../design/stages/verify/report.md): verdict, summary table,
      and what to look at first
- [x] `tolva verify <pr>`: refuses a head that moved, posts the status and report; `--dry-run`
      prints them; exit 0 pass, 1 fail, 3 pending
- [x] Review reuse after base-only updates: reviews carry the change's patch-id, and a head with
      the same change gets the earlier verdict without calling agents (done in M3)

## Exit criteria

- `tolva verify` produces a correct report on tolva's own pull requests and on Dependabot pull
  requests in another repository.
- A deliberately broken pull request (failing test, removed assertion, out-of-scope change) fails
  with the right method and evidence.
- No verdict is ever posted for a SHA other than the one verified.

## Out of scope

Runtime methods (M5), merging (M3), fixing (M3 Revise).
