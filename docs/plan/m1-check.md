# M1 Check

Make detection real: the module runtime, the first modules, and the commands that run them.
Everything in M1 is deterministic; no agent is called.

## Tasks

### Module runtime

- [ ] Module, Provider, and Rule contract from [modules.md](../design/system/modules.md) in `core`
- [ ] Provider cache keyed by provider, commit, tool version, and config
- [ ] Loader for built-in modules and repository-local rules (`.tolva/rules/`); npm modules later
- [ ] Per-module config sections validated against each module's schema
- [ ] Requirement checks: missing tools or artifacts become conformance signals
- [ ] Fingerprinting and stable signal ordering
- [ ] Indicators: values per default-branch commit, high-water marks, drawdown, and trend
      ([quality.md](../design/model/quality.md)), with the history store decided first

### Repository facts

- [ ] Detect languages, package managers, test runners, CI provider, release setup
- [ ] Read CI contract artifacts from a local path or from the latest GitHub Actions run

### Commands

- [ ] `tolva check [module|rule..]` with table, JSON, and SARIF output
- [ ] `tolva check --diff <base>`: only new signals compared with a base, for Verify in M2
- [ ] `repo:modules` and `repo:doctor`: modules, requirements, and setup problems
- [ ] `tolva init` deterministic part: facts, `.tolva/config.yml`, labels, CI workflow suggestion,
      initial high-water marks, all written to a branch and opened as a pull request
- [ ] Purpose file format and quality weights mapped to default tolerances; `normal` until written
- [ ] `tolva status`: indicators with drawdown and trend

### First modules

- [ ] Slots for three to five modules whose fixes are mostly deterministic (choice deferred; see the
      [catalog](../design/stages/improve/catalog.md))

### CI

- [ ] `tolva-dev/actions` repository with `test.yml`, `lint.yml`, `audit.yml` reusable workflows
- [ ] A `tolva check --diff` action that comments new signals on a pull request

## Exit criteria

- `tolva init` opens a correct setup pull request on tolva and on one other repository.
- `tolva check` reports the same signals locally and in CI for the same commit.
- `tolva check --diff` reports only signals introduced by a pull request.

## Out of scope

Fixes, agents, verdicts, policy.
