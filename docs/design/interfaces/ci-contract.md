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
    licenses: reports/licenses.json # pnpm: kept as tolva-sbom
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
