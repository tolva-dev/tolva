---
title: The gate in CI
description: Run tolva's deterministic Verify on every pull request with the tolva GitHub Action, and feed it your CI reports.
sidebar:
  order: 5
---

The gate is `stage:verify --ci`, run by the tolva action in your CI. It posts the `tolva/verify`
status and a report comment on every pull request. It never pushes, merges, or holds agent
credentials: reviews, merges, and everything with agents run on your machine.

## Add the action

`tolva init` writes `.github/workflows/tolva.yml` for you. To add the gate to a job you already
have, put the action as its last step, after the tests:

```yaml
- uses: tolva-dev/tolva@v0
  with:
    lcov: coverage/lcov.info # whichever reports the job produces
    junit: reports/junit.xml
    sarif: reports/lint.sarif
    licenses: reports/licenses.json # pnpm, Cargo, pip, Go, Bundler license listings
```

The workflow must run on `pull_request` and on `push` to the default branch, and needs a full
checkout (`fetch-depth: 0`) and permission to post:

```yaml
on:
  pull_request:
  push:
    branches: [main] # keeps reports of the default branch to compare against

jobs:
  gate:
    permissions:
      contents: read
      statuses: write # post the tolva/verify status
      pull-requests: write # post the report comment
```

| Event                      | What the action does                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------ |
| Pull request               | Runs `stage:verify --ci` against the reports and posts `tolva/verify` and the report |
| Push to the default branch | Uploads the reports as artifacts, for tolva on your machine to compare against later |

Pull requests from forks get the report in the job summary when the token cannot write. To post as
your GitHub App, pass its token in `token` ([identity](identity.md#in-the-gate-workflow)).

## Inputs

| Input       | What to pass                                                                                |
| ----------- | ------------------------------------------------------------------------------------------- |
| `lcov`      | An lcov or Cobertura XML coverage report                                                    |
| `junit`     | A JUnit test report, or a directory of them                                                 |
| `sarif`     | A SARIF findings report                                                                     |
| `licenses`  | A license listing of the installed packages, kept as the `tolva-sbom` CycloneDX artifact    |
| `artifacts` | A directory already holding reports as `tolva-coverage/`, `tolva-tests/`, `tolva-findings/` |
| `token`     | The token that posts the status and report; `github.token` by default                       |

Every report is optional. A missing one disables only the checks that need it: without coverage
there is no patch coverage check, without SARIF no findings from those tools.

## Which tools produce the reports

Any tool that writes the format works. Typical producers (vitest, jest, pytest, coverage.py,
JaCoCo, cargo-llvm-cov, CodeQL, ESLint, ruff, and more) are listed per artifact in the
[standard reports table](https://github.com/tolva-dev/tolva/blob/main/docs/support.md#standard-reports),
and the step for each ecosystem in
[CI artifacts](https://github.com/tolva-dev/tolva/blob/main/docs/support.md#ci-artifacts). The
artifact names and formats are the
[CI contract](https://github.com/tolva-dev/tolva/blob/main/docs/design/interfaces/ci-contract.md).

On CircleCI there is no gate yet, but tolva reads the reports a job stores with `store_artifacts`
under the artifact name as the destination prefix (`tolva-coverage/lcov.info`).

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
