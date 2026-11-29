# `repo` commands

Commands about the repository as a whole.

## `repo:init` (alias `init`)

Scope `github`. Sets a repository up once and opens the result as a pull request; it never pushes
to the default branch. `repo:init --update` re-runs it and proposes changes when the repository has
drifted.

| Step             | Kind          | Result                                                                      |
| ---------------- | ------------- | --------------------------------------------------------------------------- |
| Detect facts     | Deterministic | Languages, package managers, test runners, existing CI, release setup       |
| Investigate      | Agent         | How to start the app, critical paths, how coverage can be measured          |
| Configure        | Deterministic | `.tolva/config.yml`: enabled modules, indicator overrides, commands, policy |
| Draft purpose    | Agent         | `.tolva/purpose.md` for the owner to correct                                |
| Draft features   | Agent         | `.tolva/features/`, marked `invariant` only where claims already pass       |
| Record knowledge | Agent         | `.tolva/knowledge.md`: architecture notes and conventions for agents        |
| Labels           | Deterministic | Create the labels tolva uses                                                |
| CI               | Deterministic | Add the reusable workflows, or map existing jobs to the CI contract         |
| Baseline         | Deterministic | Run `quality:check`, record initial values as high-water marks              |

The gate workflow `init` writes runs on pull requests and on pushes to the default branch. When the
repository matches a CI recipe (JavaScript/TypeScript with vitest, Python with pytest, Go, Rust, .NET), the job
installs, tests with JUnit and coverage, writes an SBOM, and passes the reports to the tolva action;
otherwise it is the minimal gate with a pointer to the producer table. Every action is pinned to a
commit SHA, resolved from its latest release, so the new workflow passes tolva's own
`actions/unpinned-action`; a recipe whose actions cannot be pinned falls back to the minimal gate.

`result`: facts, enabled modules with requirement status, drafted files, baseline summary.
`effects`: branch, commits, pull request, labels.

## `repo:status` (alias `status`)

Scope `read`. Where the repository stands against its model.

`result`:

- purpose: approved or draft, quality weights;
- features: counts by status, `goal` features with claims passing out of total;
- quality: per aspect, indicators with value, drawdown against tolerance, trend, and status;
- open work: pull requests by stage, pending owner decisions.

Indicator values come from the history store; `repo:status` does not run checks.

## `repo:doctor`

Scope `read`. Diagnoses everything tolva needs: tools for enabled modules, GitHub authentication
and permissions, agent availability, CI contract artifacts on the latest default-branch run, and
the history store. Each problem comes with the fix, and the conformance signal it maps to.

## `repo:modules`

Scope `read`. Lists available modules, whether each applies to the repository, whether it is
enabled, and the status of each requirement and provider.
