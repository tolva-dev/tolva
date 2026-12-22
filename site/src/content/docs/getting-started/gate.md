---
title: The gate in CI
description: Measure every commit, run tolva's deterministic Verify on every pull request, and record the default branch, with tolva's GitHub Actions or a generated CircleCI config.
sidebar:
  order: 5
---

The gate is `stage:verify --ci`, run by tolva's actions in your CI. It posts the `tolva/verify`
status and a report comment on every pull request. It never pushes, merges, or holds agent
credentials: reviews, merges, and everything with agents run on your machine. The only write besides
the status and report is the record job's push of the `tolva/history` branch.

## The workflow init writes

`tolva init` writes `.github/workflows/tolva.yml` with three jobs, each one of tolva's composite
actions pinned to a commit SHA:

| Job       | When                         | What it does                                                                                                   |
| --------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `measure` | every pull request and push  | installs, tests with JUnit and coverage, writes an SBOM, then runs `tolva measure` and uploads the bundle      |
| `verify`  | pull requests                | `stage:verify --ci` from the bundle: posts `tolva/verify` and the report                                       |
| `record`  | pushes to the default branch | `quality:record` from the bundle: appends the commit's indicators to the `tolva/history` branch, one at a time |

```yaml
jobs:
  measure:
    permissions:
      contents: read
    steps:
      # checkout (fetch-depth: 0), your install and test steps
      - uses: tolva-dev/tolva/actions/measure@<sha> # vX.Y.Z
        if: ${{ !cancelled() }}
        with:
          lcov: coverage/lcov.info # whichever reports the job produces
          junit: reports/junit.xml
          sarif: reports/lint.sarif
          sbom: reports/licenses.json # a CycloneDX SBOM or a license listing
  verify:
    if: ${{ !cancelled() && github.event_name == 'pull_request' }}
    needs: measure
    permissions:
      contents: read
      statuses: write # post the tolva/verify status
      pull-requests: write # post the report comment
      actions: read # read the bundle the base's CI run uploaded
    steps:
      # checkout (fetch-depth: 0)
      - uses: tolva-dev/tolva/actions/verify@<sha>
  record:
    if: ${{ !cancelled() && github.event_name == 'push' }}
    needs: measure
    concurrency:
      group: tolva-history
      cancel-in-progress: false
    permissions:
      contents: write # push the tolva/history branch
      pull-requests: read # record how closed pull requests ended
    steps:
      # checkout (fetch-depth: 0)
      - uses: tolva-dev/tolva/actions/record@<sha>
```

The measurement bundle is the commit's artifacts plus every tool run tolva made, with a manifest
saying which producers ran and why the others were skipped
([CI contract](https://github.com/tolva-dev/tolva/blob/main/docs/design/interfaces/ci-contract.md#the-measurement-bundle)).
Verify and record read it instead of measuring again, so their jobs need no analysis tools; until
the default branch has a recorded bundle, verify measures the pull request's base in its own job,
with whatever tools that job installs.

The actions build and run `tolva-ci`, the `@tolva/ci` package: only the commands a CI job runs
(`quality:measure`, `quality:check`, `stage:verify`, `quality:record`, `quality:sbom`), with the
same options and output as `tolva`, and without the daemon, the web UI, or the stages that edit
code. The CircleCI, GitLab CI, and Bitbucket Pipelines configs init writes run the same commands
with `npx @tolva/cli` until `@tolva/ci` is published to npm.

Pull requests from forks get the report in the job summary when the token cannot write. To post as
your GitHub App, pass its token in the verify action's `token` ([identity](identity.md#in-the-gate-workflow)).

### Inputs of the measure action

| Input       | What to pass                                                                                               |
| ----------- | ---------------------------------------------------------------------------------------------------------- |
| `lcov`      | An lcov or Cobertura XML coverage report                                                                   |
| `junit`     | A JUnit test report, or a directory of them                                                                |
| `sarif`     | A SARIF findings report                                                                                    |
| `sbom`      | A CycloneDX SBOM or a license listing of the installed packages                                            |
| `artifacts` | A directory already holding reports as `tolva-coverage/`, `tolva-tests/`, `tolva-findings/`, `tolva-sbom/` |
| `upload`    | `false` to keep the bundle in the job (its directory is the `bundle` output) instead of uploading it       |

The verify and record actions take `bundle` (a directory, the run's `tolva-measure` artifact by
default) and `token`.

Every report is optional. A missing one disables only the checks that need it: without coverage
there is no patch coverage check, without SARIF no findings from those tools.

## One step in an existing job

To add the gate to a job you already have instead, put the root action as its last step, after the
tests; it judges pull requests and keeps the reports of the default branch in one step, measuring
inside `stage:verify` rather than through a bundle:

```yaml
- uses: tolva-dev/tolva@v0
  with:
    lcov: coverage/lcov.info # whichever reports the job produces
    junit: reports/junit.xml
    sarif: reports/lint.sarif
    licenses: reports/licenses.json # pnpm, Cargo, pip, Go, Bundler license listings
```

The workflow must run on `pull_request` and on `push` to the default branch, and needs a full
checkout (`fetch-depth: 0`) and permission to post (`statuses: write`, `pull-requests: write`).

| Event                      | What the action does                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------ |
| Pull request               | Runs `stage:verify --ci` against the reports and posts `tolva/verify` and the report |
| Push to the default branch | Uploads the reports as artifacts, for tolva on your machine to compare against later |

Its inputs are `lcov`, `junit`, `sarif`, `licenses` (kept as the `tolva-sbom` CycloneDX artifact),
`artifacts`, and `token`.

## Which tools produce the reports

Any tool that writes the format works. Typical producers (vitest, jest, pytest, coverage.py,
JaCoCo, cargo-llvm-cov, CodeQL, ESLint, ruff, and more) are listed per artifact in the
[standard reports table](https://github.com/tolva-dev/tolva/blob/main/docs/support.md#standard-reports),
and the step for each ecosystem in
[CI artifacts](https://github.com/tolva-dev/tolva/blob/main/docs/support.md#ci-artifacts). The
artifact names and formats are the
[CI contract](https://github.com/tolva-dev/tolva/blob/main/docs/design/interfaces/ci-contract.md).

## On CircleCI

When the repository has `.circleci/config.yml`, `tolva init` writes `.circleci/tolva.yml` beside it
and leaves your config as it is. The config uses no orbs and pins every image by digest:

| Job       | When                        | What it does                                                                                   |
| --------- | --------------------------- | ---------------------------------------------------------------------------------------------- |
| `test`    | every pipeline              | for JavaScript, Go, and Python: installs and tests in a CircleCI image, and stores the reports |
| `measure` | every pipeline              | runs `tolva measure`, which reads the stored reports back, and keeps the bundle                |
| `verify`  | branches other than default | `stage:verify --ci` from the bundle: posts `tolva/verify` and the report                       |
| `record`  | the default branch          | `quality:record` from the bundle, one at a time (`serial-group`)                               |

Before merging:

1. CircleCI reads `.circleci/config.yml` unless a pipeline names another file. Add a pipeline in
   the project settings whose config file is `.circleci/tolva.yml`, or copy its jobs and workflow
   into your config.
2. Create a context named `tolva` with `GH_TOKEN` (a token that may post commit statuses and
   comments and push `tolva/history`) and `CIRCLE_TOKEN` (a CircleCI API token, which reads the
   jobs' artifacts of a private project).
3. Turn on _Only build pull requests_, so a branch is verified once its pull request opens. Builds of
   pull requests from forks get no context and are not verified.

A job of your own can also store reports for tolva with `store_artifacts`, under the artifact name
as the destination prefix (`tolva-coverage/lcov.info`).

## Require it

Make `tolva/verify` a required check in your branch protection so nothing merges without it. Land
also reads it: tolva merges only a head whose `tolva/verify` passed.

## What it does not run

- **No agents.** `judge-case` and classification calls never run in CI.
- **No tool downloads** unless allowed: local analysis tools come from the runner's PATH only. Install
  the tools you want in the job at their pinned versions; [troubleshooting](../guides/troubleshooting.md#a-module-is-skipped)
  says how to see which.
- **Runtime checks run** when the base branch declares them, since CI is already a sandbox for the
  pull request's code ([runtime verification](../guides/runtime-verification.md)).
