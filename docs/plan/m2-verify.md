# M2 Verify

Judge any pull request head and explain the result. After M2, every pull request on the owner's
repositories can get a tolva report, even before tolva merges anything.

## Tasks

### Forge

- [ ] `forge` package: pull requests, diffs, check runs, comments, labels, artifacts via the GitHub API
- [ ] Check runs bound to the head SHA; a summary comment updated in place

### Agents

- [ ] `agents` package: one interface over Claude Code and Codex, running in an isolated worktree
- [ ] Structured output parsing, timeouts, and usage accounting per call
- [ ] Reviewer selection that prefers a model other than the change's author

### Methods

- [ ] Static: CI verdicts from contract artifacts, `tolva check --diff`, patch coverage, test
      tampering, diff budget ([static.md](../design/stages/verify/static.md))
- [ ] Model: code review, intent conformance, test adequacy, risk assessment, change summary
      ([model.md](../design/stages/verify/model.md))
- [ ] Finding verification: a refutation pass, and conversion of findings into tests where possible
- [ ] Method selection from change facts and policy ([selection.md](../design/stages/verify/selection.md))
- [ ] Layer ordering with early stop and per-change agent budget

### Model checks

- [ ] Feature file format and claim parsing ([features.md](../design/model/features.md))
- [ ] Indicator breach check: drawdown and trend after the change, against default-branch history
- [ ] Transition checks separated from state checks in method selection and the report
- [ ] `tolva init` agent part: draft purpose and features for the owner to correct

### Report and command

- [ ] Report rendering per [report.md](../design/stages/verify/report.md)
- [ ] `tolva verify <pr>`: run selected methods, post check runs and the report; `--dry-run` prints them
- [ ] Verdict reuse after base-only updates when inputs did not change

## Exit criteria

- `tolva verify` produces a correct report on tolva's own pull requests and on Dependabot pull
  requests in another repository.
- A deliberately broken pull request (failing test, removed assertion, out-of-scope change) fails
  with the right method and evidence.
- No verdict is ever posted for a SHA other than the one verified.

## Out of scope

Runtime methods (M5), merging (M3), fixing (M3 Revise).
