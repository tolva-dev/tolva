# M1 Check

Make detection real: the module runtime, the first modules, and the commands that run them.
Everything in M1 is deterministic; no agent is called.

## Tasks

### Module runtime

- [x] Module, Provider, and Rule contract from [modules.md](../design/interfaces/modules.md) in `core`
- [ ] Provider cache keyed by provider, commit, tool version, and config
- [ ] Loader for built-in modules (done) and repository-local rules (`.tolva/rules/`); npm modules
      later
- [ ] Per-module config sections validated against each module's schema
- [x] Artifact requirements: a module whose artifact is missing is skipped with the reason
- [ ] Tool requirements, and missing requirements as conformance signals
- [x] Fingerprinting and stable signal ordering
- [x] Indicators: values per default-branch commit in `tolva/history`, high-water marks, drawdown,
      and trend; `quality:record` runs in CI after every merge
      ([quality.md](../design/model/quality.md))

### Repository facts

- [x] Detect languages, package managers, test runners, and CI provider from marker files
- [x] Read CI contract artifacts from a local directory (`--artifacts <dir>`, laid out as
      `actions/download-artifact` writes them); downloading from a GitHub Actions run comes with M2

### Commands

- [x] `tolva check [module|rule..]` with table, JSON, and SARIF output, and `--fail-on any|breach`
- [x] `tolva check --diff <base>`: new, unchanged, and resolved signals against a git revision,
      with `--fail-on new`
- [x] `repo:modules` and `repo:doctor`: modules, facts, rules, and setup problems (requirements
      come with the first module that needs an external tool)
- [x] `tolva init` deterministic part: facts, `.tolva/config.yml`, a purpose draft from the README,
      a pinned workflow running `check --diff` on pull requests and `quality:record` on the default
      branch, and the baseline in the pull request body; committed with a temporary index and opened as
      a pull request without touching the checkout (labels come with M3, which first uses them)
- [x] Purpose file format and quality weights mapped to default tolerances; `normal` until written;
      `purpose:show`, and purpose issues in `repo:doctor`
- [x] `tolva status`: purpose state and indicators with drawdown and trend from history (features and
      open work come with M2 and M3)

### First modules

- [x] `actions`: unpinned actions, missing token permissions, `pull_request_target` checkouts of
      pull request code; needs no external tool, so it applies to every repository on GitHub Actions
- [x] `repository`: missing license or README, ecosystems no Dependabot or Renovate config covers
- [x] `ci`: CircleCI config 2.0, disabled workflow commands such as `::set-output`, retired runners
- [x] `coverage`: line coverage from the `tolva-coverage` artifact as an indicator that should rise,
      with the files with the most uncovered lines as signals; skipped when the artifact is missing
- [ ] Modules that need external tools (licenses of dependencies, unused code) (see the
      [catalog](../design/stages/improve/catalog.md))

### CI

- [x] One gate action for other repositories, `tolva-dev/tolva@v0` (`action.yml`): it takes the
      reports the job already produces, gates pull requests with `stage:verify --ci`, and keeps the
      reports as artifacts on the default branch; it builds tolva from its own tag until releases exist
- [x] tolva gates its own pull requests with the same action (`uses: ./`)

## Exit criteria

- `tolva init` opens a correct setup pull request on tolva and on one other repository.
- `tolva check` reports the same signals locally and in CI for the same commit.
- `tolva check --diff` reports only signals introduced by a pull request.

## Out of scope

Fixes, agents, verdicts, policy.
