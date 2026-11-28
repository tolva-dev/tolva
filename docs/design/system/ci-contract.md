# CI contract

CI does the deterministic work that must run in a clean environment and publishes the results in
standard formats. tolva reads those results; it does not care which CI produced them.

## Artifacts

| Artifact name    | Format            | Read by                                                 |
| ---------------- | ----------------- | ------------------------------------------------------- |
| `tolva-tests`    | JUnit XML         | Verify (failing tests), Improve (flaky tests)           |
| `tolva-coverage` | lcov or Cobertura | Improve (coverage gaps), Verify (coverage change)       |
| `tolva-findings` | SARIF             | Improve (lint, security, analysis findings)             |
| `tolva-sbom`     | CycloneDX         | Improve and Verify (dependency and vulnerability rules) |

A repository satisfies the contract when its CI publishes the artifacts it can produce. Missing
artifacts disable the rules that need them and show up as a conformance signal.

## Reusable workflows

`tolva-dev/actions` provides reusable workflows for repositories without suitable CI:

| Workflow    | Runs                                        | Publishes                       |
| ----------- | ------------------------------------------- | ------------------------------- |
| `test.yml`  | The repository's test command with coverage | `tolva-tests`, `tolva-coverage` |
| `lint.yml`  | Linters and type checks with SARIF output   | `tolva-findings`                |
| `audit.yml` | Dependency audit and SBOM                   | `tolva-sbom`, `tolva-findings`  |

Commands come from `.tolva/config.yml`, so the workflows stay generic across ecosystems.
Repositories with existing CI keep it and only upload artifacts under these names.

## What runs where

| Work                          | Where                            | Why                                           |
| ----------------------------- | -------------------------------- | --------------------------------------------- |
| Lint, tests, build, audit     | CI                               | Clean environment, results everyone can see   |
| Rules over artifacts          | Local (or CI with `tolva check`) | Deterministic and cheap either way            |
| Agents, behavior verification | Local by default                 | Cost, real environment, no write tokens in CI |
| Merges and pushes             | Local                            | Write access stays on the owner's machine     |

Pull requests from forks never trigger anything that holds write access or secrets.
