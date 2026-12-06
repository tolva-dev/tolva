# Module catalog

Modules tolva could ship, grouped by concern. Each row is a rule or a small family of rules. Fix
says how a signal is resolved: **D** deterministic, **A** agent, **R** report only. **Status** is ✅
shipped (with the built-in rule), 🟡 partly shipped, or ⬜ not yet; [support.md](../../../support.md)
summarizes what tolva supports by ecosystem and tool. Repositories add their own rules through
[plugins and pattern rules](../../interfaces/modules.md#plugins), as in
[the example plugin](../../../../examples/tolva-plugin-license-header/README.md). Which languages
are built in, and how each ecosystem produces CI artifacts, is in
[support.md](../../../support.md#ci-artifacts).

## Hygiene

| Rule                                | Signal source                        | Fix                                  | Status                                                    |
| ----------------------------------- | ------------------------------------ | ------------------------------------ | --------------------------------------------------------- |
| Unused exports, files, dependencies | knip, vulture, cargo-machete         | D (dependencies), A (files, exports) | 🟡 `unused/*` (JavaScript, TypeScript; Rust dependencies) |
| Dead feature flags                  | Flags fully rolled out in config     | A                                    | ⬜                                                        |
| Commented-out code                  | Pattern detection                    | D                                    | ⬜                                                        |
| Aging TODO and FIXME                | Comment age from blame               | R, or A when the note is concrete    | ✅ `notes/aging`                                          |
| Duplicate code                      | tolva-metrics, or jscpd (local tool) | A                                    | ✅ `duplicates/block`                                     |

`notes/aging` reads TODO, FIXME, XXX, and HACK comments in source and configuration files (not
documentation, vendored, or generated files) and dates each by the blame of its line, through the
read-only `blame` of the check's file system, for the working tree and for committed trees alike.
Notes older than `modules.notes.maxAgeDays` (365) that do not already reference an issue are
signals. A note with text is agent-fixable: resolve it, point it at an issue, or delete the comment
when it is obsolete, never the code. A bare keyword is report only, and
`modules.notes.reportOnly: true` makes every signal report only.

## Tests

| Rule                                   | Signal source                  | Fix | Status                                                               |
| -------------------------------------- | ------------------------------ | --- | -------------------------------------------------------------------- |
| Coverage gaps                          | lcov, least-covered file first | A   | ✅ `coverage/lines`                                                  |
| Surviving mutants                      | Mutation testing on hot files  | A   | ⬜ (designed, [#381](https://github.com/tolva-dev/tolva/issues/381)) |
| Flaky tests                            | JUnit history across runs      | A   | ✅ `tests/flaky`                                                     |
| Slow tests                             | JUnit durations                | A   | ✅ `tests/slow`                                                      |
| Missing test harness or coverage in CI | Repository facts               | A   | ✅ `manifest/no-test-script`                                         |
| Focused and overlong test cases        | tolva-metrics test cases       | A   | ✅ `tests/focused`, `tests/long-test`                                |

## Code metrics

| Rule                                     | Signal source                     | Fix | Status                                                                      |
| ---------------------------------------- | --------------------------------- | --- | --------------------------------------------------------------------------- |
| Complexity (cyclomatic, cognitive)       | tolva-metrics, else lizard        | A   | 🟡 `complexity/complex-function` (cyclomatic)                               |
| Function and file length                 | tolva-metrics, else lizard, lines | A   | ✅ `complexity/long-function`, `metrics/long-files`                         |
| Deep nesting                             | tolva-metrics                     | A   | ✅ `complexity/deep-nesting`                                                |
| Swallowed exceptions, flags, god files   | tolva-metrics smells              | A   | ✅ `smells/swallowed-exception`, `smells/flag-arguments`, `smells/god-file` |
| Hotspots                                 | tolva-metrics history             | R   | ✅ `metrics/hotspot-top-score`, Improve tie-breaks                          |
| Module cycles and forbidden dependencies | dependency-cruiser, import graphs | A   | ⬜                                                                          |
| Coupling (fan-in, fan-out)               | Import graph                      | R   | ⬜                                                                          |

Metrics are indicators with drawdown tolerances from the purpose; see [quality.md](../../model/quality.md).

## Types

| Rule                                              | Signal source               | Fix | Status                                                 |
| ------------------------------------------------- | --------------------------- | --- | ------------------------------------------------------ |
| Type escapes (`any`, `ts-ignore`, `type: ignore`) | AST counts                  | A   | ✅ `types/escapes`                                     |
| Strict mode not enabled                           | Compiler config             | A   | ✅ `types/strict-off`                                  |
| Type coverage                                     | type-coverage, mypy reports | A   | 🟡 `types/coverage` (lines without escapes, raw value) |

## Dependencies

| Rule                                     | Signal source                                   | Fix | Status                           |
| ---------------------------------------- | ----------------------------------------------- | --- | -------------------------------- |
| Outdated beyond what Dependabot can land | Registry and failed update pull requests        | A   | ⬜                               |
| Deprecated or abandoned packages         | Registry metadata                               | A   | ⬜                               |
| Missing lockfile                         | Manifests that call for one                     | D   | ✅ `lockfile/missing`            |
| Lockfile out of date with the manifests  | Lockfile and manifests                          | D   | ✅ `lockfile/out-of-date`        |
| Duplicate versions in the lockfile       | Lockfile                                        | D   | ✅ `lockfile/duplicate-versions` |
| Unsupported runtimes and images          | EOL data for Node, Python, runners, base images | A   | ✅ `runtime/end-of-life`         |

## Security

| Rule                    | Signal source                                                       | Fix                                        | Status                                      |
| ----------------------- | ------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------- |
| Vulnerable dependencies | OSV-Scanner (local tool) over every lockfile                        | D when a fixed version is in range, else A | ✅ `vulnerabilities/vulnerable-dependency`  |
| Code findings           | CodeQL, Semgrep (SARIF)                                             | A                                          | ✅ `sarif/security`, `sarif/findings`       |
| Repository code rules   | Semgrep (local tool) with `.semgrep.yml` and `.semgrep/` rules      | D with the rule's `fix`, else A            | ✅ `patterns/security`, `patterns/findings` |
| Workflow hardening      | Unpinned actions, broad `permissions`, `pull_request_target` misuse | D                                          | ✅ `actions/*`                              |
| Container hardening     | hadolint (local tool), root user, unpinned base images              | A                                          | ✅ `container/*`                            |
| Workflow hardening      | zizmor (local tool, offline audits)                                 | A                                          | ✅ `workflows/zizmor`                       |
| Secrets                 | Built-in token formats, gitleaks (local tool)                       | R                                          | ✅ `secrets/committed`, `secrets/gitleaks`  |
| Dynamic code execution  | tolva-metrics smells (`eval`, `new Function`, shell commands)       | A                                          | ✅ `security/eval-call`                     |
| Secrets in history      | gitleaks over the git history                                       | R                                          | ⬜                                          |

## Licenses

| Rule                                             | Signal source                               | Fix                            | Status                                                      |
| ------------------------------------------------ | ------------------------------------------- | ------------------------------ | ----------------------------------------------------------- |
| Dependency license incompatible with the project | SBOM and license data against an allow list | R, or A to replace the package | ⬜                                                          |
| Unknown or missing dependency license            | SBOM                                        | R                              | ⬜                                                          |
| Missing license file or manifest field           | Repository facts                            | D                              | ✅ `repository/missing-license`, `manifest/missing-license` |
| Missing attribution or NOTICE entries            | SBOM                                        | D                              | ⬜                                                          |

## Conformance

| Rule                                          | Signal source                        | Fix | Status                               |
| --------------------------------------------- | ------------------------------------ | --- | ------------------------------------ |
| Lint and format configured and enforced       | Repository facts                     | A   | ✅ `manifest/no-linter`              |
| CI contract artifacts published               | CI runs                              | A   | ⬜                                   |
| Deprecated CI syntax                          | Workflow and CircleCI config parsing | D   | ✅ `ci/*`                            |
| Workflow errors                               | actionlint (local tool)              | A   | ✅ `workflows/actionlint`            |
| Shell script errors                           | shellcheck (local tool)              | D   | ✅ `shell/shellcheck`                |
| Lint findings when CI publishes no SARIF      | ruff, golangci-lint (local tools)    | D   | ✅ `lint/ruff`, `lint/golangci-lint` |
| Dependabot or Renovate covers every ecosystem | Config against detected ecosystems   | D   | ✅ `repository/uncovered-ecosystem`  |
| Manifest version matches tags                 | Manifests and tags                   | D   | ⬜                                   |

## Documentation

| Rule                                      | Signal source                     | Fix | Status                    |
| ----------------------------------------- | --------------------------------- | --- | ------------------------- |
| Broken links                              | Link checker                      | D   | ✅ `docs/broken-link`     |
| Required README sections                  | Markdown structure                | A   | ✅ `docs/readme-sections` |
| Docs drift from CLI help or config schema | Generated help compared with docs | A   | ⬜                        |
| Undocumented public API                   | API extractor                     | A   | ⬜                        |

## Performance and size

| Rule                                  | Signal source      | Fix | Status                                                  |
| ------------------------------------- | ------------------ | --- | ------------------------------------------------------- |
| Bundle or binary size over budget     | size-limit, bloaty | A   | ⬜                                                      |
| Benchmark regressions                 | `tolva-bench`      | A   | ✅ `bench/regression` (Verify, decide; Improve, `perf`) |
| Benchmarks over their target          | `tolva-bench`      | A   | ✅ `bench/slow` (Improve, `perf`)                       |
| N+1 queries and blocking I/O patterns | Static patterns    | A   | ⬜                                                      |

## Beyond code

| Rule                   | Signal source                                          | Fix     | Status           |
| ---------------------- | ------------------------------------------------------ | ------- | ---------------- |
| Accessibility          | axe on rendered screens                                | A       | ⬜               |
| Missing translations   | i18n key comparison                                    | R, or A | ⬜               |
| Infrastructure as code | tflint, terraform validate, kube-linter                | A       | ⬜               |
| Repository settings    | Branch protection, labels, code security configuration | D       | ⬜               |
| Community health files | SECURITY.md, CONTRIBUTING, code of conduct, templates  | A       | ✅ `community/*` |
