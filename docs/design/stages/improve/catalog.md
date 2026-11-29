# Module catalog

Modules tolva could ship, grouped by concern. Each row is a rule or a small family of rules. Fix
says how a signal is resolved: **D** deterministic, **A** agent, **R** report only. Which rows ship
when, for which languages, and through which tools is planned in
[modules-and-tools.md](../../../plan/modules-and-tools.md).

## Hygiene

| Rule                                | Signal source                    | Fix                               |
| ----------------------------------- | -------------------------------- | --------------------------------- |
| Unused exports, files, dependencies | knip, vulture, cargo-udeps       | D                                 |
| Dead feature flags                  | Flags fully rolled out in config | A                                 |
| Commented-out code                  | Pattern detection                | D                                 |
| Aging TODO and FIXME                | Comment age from blame           | R, or A when the note is concrete |
| Duplicate code                      | jscpd                            | A                                 |

## Tests

| Rule                                   | Signal source                     | Fix |
| -------------------------------------- | --------------------------------- | --- |
| Coverage gaps                          | lcov weighted by change frequency | A   |
| Surviving mutants                      | Mutation testing on hot files     | A   |
| Flaky tests                            | JUnit history across runs         | A   |
| Slow tests                             | JUnit durations                   | A   |
| Missing test harness or coverage in CI | Repository facts                  | A   |

## Code metrics

| Rule                                     | Signal source                     | Fix |
| ---------------------------------------- | --------------------------------- | --- |
| Complexity (cyclomatic, cognitive)       | Language analyzers                | A   |
| Function and file length                 | AST                               | A   |
| Hotspots                                 | Complexity × change frequency     | A   |
| Module cycles and forbidden dependencies | dependency-cruiser, import graphs | A   |
| Coupling (fan-in, fan-out)               | Import graph                      | R   |

Metrics are indicators with drawdown tolerances from the purpose; see [quality.md](../../model/quality.md).

## Types

| Rule                                              | Signal source               | Fix |
| ------------------------------------------------- | --------------------------- | --- |
| Type escapes (`any`, `ts-ignore`, `type: ignore`) | AST counts                  | A   |
| Strict mode not enabled                           | Compiler config             | A   |
| Type coverage                                     | type-coverage, mypy reports | A   |

## Dependencies

| Rule                                     | Signal source                                   | Fix |
| ---------------------------------------- | ----------------------------------------------- | --- |
| Outdated beyond what Dependabot can land | Registry and failed update pull requests        | A   |
| Deprecated or abandoned packages         | Registry metadata                               | A   |
| Duplicate versions in the lockfile       | Lockfile                                        | D   |
| Unsupported runtimes and images          | EOL data for Node, Python, runners, base images | A   |

## Security

| Rule                    | Signal source                                                       | Fix                                   |
| ----------------------- | ------------------------------------------------------------------- | ------------------------------------- |
| Vulnerable dependencies | Audit, OSV, Dependabot alerts                                       | D when a fixed version exists, else A |
| Code findings           | CodeQL, Semgrep (SARIF)                                             | A                                     |
| Workflow hardening      | Unpinned actions, broad `permissions`, `pull_request_target` misuse | D                                     |
| Container hardening     | hadolint, root user, unpinned base images                           | D                                     |
| Secrets in history      | gitleaks                                                            | R                                     |

## Licenses

| Rule                                             | Signal source                               | Fix                            |
| ------------------------------------------------ | ------------------------------------------- | ------------------------------ |
| Dependency license incompatible with the project | SBOM and license data against an allow list | R, or A to replace the package |
| Unknown or missing dependency license            | SBOM                                        | R                              |
| Missing license file or manifest field           | Repository facts                            | D                              |
| Missing attribution or NOTICE entries            | SBOM                                        | D                              |

## Conformance

| Rule                                          | Signal source                        | Fix |
| --------------------------------------------- | ------------------------------------ | --- |
| Lint and format configured and enforced       | Repository facts                     | A   |
| CI contract artifacts published               | CI runs                              | A   |
| Deprecated CI syntax                          | Workflow and CircleCI config parsing | D   |
| Dependabot or Renovate covers every ecosystem | Config against detected ecosystems   | D   |
| Manifest version matches tags                 | Manifests and tags                   | D   |

## Documentation

| Rule                                      | Signal source                     | Fix |
| ----------------------------------------- | --------------------------------- | --- |
| Broken links                              | Link checker                      | D   |
| Required README sections                  | Markdown structure                | A   |
| Docs drift from CLI help or config schema | Generated help compared with docs | A   |
| Undocumented public API                   | API extractor                     | A   |

## Performance and size

| Rule                                        | Signal source      | Fix |
| ------------------------------------------- | ------------------ | --- |
| Bundle or binary size over budget           | size-limit, bloaty | A   |
| Benchmark regressions on the default branch | Benchmark history  | A   |
| N+1 queries and blocking I/O patterns       | Static patterns    | A   |

## Beyond code

| Rule                   | Signal source                                          | Fix     |
| ---------------------- | ------------------------------------------------------ | ------- |
| Accessibility          | axe on rendered screens                                | A       |
| Missing translations   | i18n key comparison                                    | R, or A |
| Infrastructure as code | tflint, terraform validate, kube-linter                | A       |
| Repository settings    | Branch protection, labels, code security configuration | D       |
