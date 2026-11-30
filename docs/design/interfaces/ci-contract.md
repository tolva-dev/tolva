# CI contract

CI does the deterministic work that must run in a clean environment and publishes the results in
standard formats. tolva reads those results; it does not care which CI produced them.

## Artifacts

| Artifact name    | Format                               | Read by                                                          |
| ---------------- | ------------------------------------ | ---------------------------------------------------------------- |
| `tolva-tests`    | JUnit XML                            | Verify (failing tests), Improve (slow and flaky tests)           |
| `tolva-coverage` | lcov (`.info`) or Cobertura (`.xml`) | Improve (coverage gaps), Verify (coverage change)                |
| `tolva-findings` | SARIF                                | Improve (lint, security, analysis findings; not tolva's own run) |
| `tolva-sbom`     | CycloneDX                            | Improve and Verify (dependency and vulnerability rules)          |

Generate `tolva-sbom` from installed packages: scanners read licenses from them, and most lockfiles
carry none. syft reads a pnpm project from `pnpm-lock.yaml` even after install, so its licenses stay
mostly unknown; tolva then reports one signal for the SBOM instead of one per package, pointing to
`tolva repo:init`. For pnpm the gate workflow instead runs `pnpm licenses list --json --recursive`,
which reads each installed package's `package.json` and runs no package scripts, and passes the file
to the gate action's `licenses` input; the action converts it (`quality:sbom`) and keeps it as
`tolva-sbom` in CycloneDX JSON. `@cyclonedx/cyclonedx-npm` was rejected because it reads npm's tree
only, and `@cyclonedx/cdxgen` because it is a large tool that may run package managers and their
scripts to resolve a project.

The same listing step, with its own report format, replaces syft where it cannot see licenses. Each
runs after the tests and executes no project or dependency code:

| Ecosystem | Listing step                                                             | Format           | Why it runs no project code                                                                                                   |
| --------- | ------------------------------------------------------------------------ | ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| pnpm      | `pnpm licenses list --json --recursive`                                  | `pnpm-licenses`  | reads each installed package's `package.json`; no lifecycle scripts                                                           |
| Cargo     | `cargo metadata --format-version 1 --locked`                             | `cargo-metadata` | resolves `Cargo.lock` and reads the packages' `Cargo.toml` (`license`); builds nothing, so no build script or proc macro runs |
| pip, uv   | `python -m pip inspect`; uv: `uvx pip --python .venv/bin/python inspect` | `pip-inspect`    | reads each installed `*.dist-info/METADATA` (`License-Expression`, `License`, license classifiers); imports no package        |

syft reads Cargo projects from `Cargo.lock`, which has no licenses, and Python only from what lies in
the scanned directory: a pip install into the runner's interpreter leaves just `requirements.txt`.
`cargo metadata` downloads the locked packages the build did not need (other targets) to read their
manifests, so it runs without `--offline`; workspace members and path dependencies (no `source`) are
the repository's own code and left out, and the deprecated `MIT/Apache-2.0` is read as
`MIT OR Apache-2.0`. `pip inspect` is part of pip, so no extra tool is installed; `pip-licenses` was
rejected because it has to be installed into the environment it lists. Distributions installed from
a local directory (PEP 610 `dir_info`, as `pip install -e .` and `uv sync` install the project) are
left out. Starting the interpreter still processes the environment's `.pth` files, as every Python
start does, after the test step has already run the project in that job. Go and Ruby keep syft: `go-licenses` loads packages through `go list` with cgo and
classifies license files itself, and an installed gem's specification is loaded as Ruby, so neither
has a listing that is both cheap and runs no code yet.

A repository satisfies the contract when its CI publishes the artifacts it can produce. Missing
artifacts disable the rules that need them and show up as a conformance signal.

## Where tolva reads them

tolva reads a commit's artifacts from the CI providers it detects for the repository, in order
(`CiProvider.artifacts`, [providers](providers.md#ciprovider)); `--artifacts <dir>` reads a local
directory of `<name>/<files>` instead.

- **GitHub Actions**: an artifact uploaded under the name, from the commit's completed workflow runs,
  through the forge's credential. The gate action uploads them.
- **CircleCI**: files a job stored under the name as a path prefix, from the commit's newest
  pipeline that stored any; a path two parallel nodes both stored is kept once per job and node.
  `tolva repo:init` lists the steps in its pull request:

  ```yaml
  - store_artifacts:
      path: coverage/lcov.info
      destination: tolva-coverage/lcov.info
  - store_artifacts:
      path: reports/junit.xml
      destination: tolva-tests/junit.xml
  ```

  A private project needs a CircleCI API token, `ci.circleci.token` in the owner config or
  `CIRCLE_TOKEN`; `ci.circleci.project` overrides the project slug taken from `origin`
  (`gh/<owner>/<name>`). The token is only sent to CircleCI and never reaches an agent.

## The gate action

One entry point, added as the last step of a repository's existing CI job:

```yaml
- uses: tolva-dev/tolva@v0
  with:
    lcov: coverage/lcov.info # whichever reports the job produces
    junit: reports/junit.xml
    sarif: reports/lint.sarif
    licenses: reports/licenses.json # pnpm, Cargo, pip: kept as tolva-sbom
```

On a pull request it runs `stage:verify --ci` against the reports and posts the `tolva/verify`
status and report; on a push to the default branch it uploads the reports under the artifact names
above, for the owner's machine to read later. The repository never wires tolva's internals.

## What runs where

CI holds the gates; everything else runs on the owner's machine.

| Work                                                        | Where | Why                                                                              |
| ----------------------------------------------------------- | ----- | -------------------------------------------------------------------------------- |
| Lint, tests, build, audit                                   | CI    | Clean environment, results everyone can see                                      |
| The gate: deterministic Verify (`stage:verify --ci`)        | CI    | A verdict on every pull request, requirable by branch protection                 |
| Reviews: code review and dependency review (`stage:review`) | Local | Agents, cost, and no agent tokens in CI; advisory unless land rules require them |
| History, Land, Revise, Improve, Build, init                 | Local | Write access and agents stay on the owner's machine                              |

The gate posts a status and a comment; it never pushes, merges, or holds agent credentials. Pull
requests from forks get the report in the job summary when the token cannot write.
