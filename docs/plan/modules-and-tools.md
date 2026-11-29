# Modules, languages, and external tools

How the [module catalog](../design/stages/improve/catalog.md) gets filled, which languages come
first, and how tolva uses tools it does not ship.

## Languages

Tiers follow the repositories tolva is meant to run on first (the owner's, by primary language of
repositories pushed in 2026: TypeScript 16, Ruby 10, Rust 7, JavaScript 4, Kotlin 3, HCL 1).

| Tier | Languages             | Meaning                                                             |
| ---- | --------------------- | ------------------------------------------------------------------- |
| 1    | TypeScript/JavaScript | Every module that applies has a rule for it; `init` writes its CI   |
| 1    | Ruby, Rust            | Same as above                                                       |
| 2    | Kotlin/JVM, Python    | Language-neutral modules and SARIF/lcov/JUnit; language rules later |
| 3    | Go, others            | Language-neutral modules only, until a repository needs more        |

Language-neutral modules (repository, actions, ci, features, metrics, docs, container, runtime,
SARIF, SBOM licenses) work on every tier.

## Three ways to get a signal

| Route        | How                                                                  | Needs                                     | Good for                                    |
| ------------ | -------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------- |
| In-process   | The module reads files with its own parser                           | Nothing                                   | Config, manifests, workflows, simple scans  |
| CI artifacts | The repository's CI runs the tool and uploads the contract artifacts | The CI contract (`tolva init` sets it up) | Coverage, tests, linters, security scanners |
| Local tool   | tolva runs a pinned tool in a worktree of the commit                 | The tool on the machine, `requires.tools` | Whole-repo analysis CI does not run         |

Prefer the first route, then the second. CI artifacts keep the gate and local checks on the same
evidence and put the tool's version under the repository's control. A local tool is the fallback
when nothing in CI produces the evidence.

### CI artifacts

The contract already defines `tolva-coverage` (lcov), `tolva-tests` (JUnit), `tolva-findings`
(SARIF), and `tolva-sbom`. Each tier-1 language needs a known way to produce them:

| Artifact | TypeScript/JavaScript              | Ruby                              | Rust                    | Kotlin/JVM          | Python              |
| -------- | ---------------------------------- | --------------------------------- | ----------------------- | ------------------- | ------------------- |
| lcov     | vitest/jest `--coverage` with lcov | simplecov + simplecov-lcov        | cargo-llvm-cov `--lcov` | Kover/JaCoCo → lcov | coverage.py `lcov`  |
| JUnit    | vitest/jest junit reporter         | rspec_junit_formatter             | cargo-nextest junit     | Gradle test reports | pytest `--junitxml` |
| SARIF    | ESLint SARIF formatter, CodeQL     | RuboCop SARIF formatter, Brakeman | clippy-sarif            | detekt SARIF        | ruff SARIF          |
| SBOM     | anchore/sbom-action (CycloneDX)    | same                              | same                    | same                | same                |

`tolva init` writes these steps into the gate workflow for the languages it detects.

### Local tools

A module declares `requires.tools` (name, version, how to run it). tolva runs the tool in a
worktree of the commit with a timeout, caches the output by tree hash, and skips the module with a
reason when the tool is missing; `repo:doctor` lists what is missing. Tools run only from pinned
versions (`npx -y pkg@x.y.z`, `uvx tool==x.y.z`, a binary on the PATH whose version matches), never
from the repository under review, so a pull request cannot change what tolva executes.

## Adoption order

### Phase A: in-process modules (no tools)

- [x] types: type escapes, TypeScript strict mode
- [x] metrics: long files
- [x] docs: broken relative links, README sections
- [x] runtime: end-of-life Node, Ruby, and Python versions in version files, workflows, CircleCI,
      and Dockerfiles
- [x] container: unpinned base images, no non-root `USER`
- [x] manifest: missing `license` in package.json (deterministic from the license file), no linter
      configured, no test script
- [x] lockfile: duplicate versions of a package within one major (pnpm, npm, yarn v1; report only
      until Phase D runs the dedupe)
- [x] tests: slow tests from the `tolva-tests` JUnit artifact

### Phase B: CI artifacts

- [x] sarif: every result in `tolva-findings` as a signal, grouped per tool and rule, with the
      tool's severity; covers CodeQL, ESLint, RuboCop, clippy, detekt, ruff, hadolint, Semgrep
- [ ] licenses: dependency licenses from `tolva-sbom` against an allow list
- [ ] tests: flaky tests from JUnit history on `tolva/history`
- [ ] `init` writes the artifact steps per tier-1 language

### Phase C: local tools

- [ ] Tool runner: `requires.tools`, pinned versions, cache by tree hash, timeouts, `doctor`
- [ ] vulnerabilities: OSV-Scanner over every lockfile (one tool for npm, Bundler, Cargo, Gradle,
      PyPI); deterministic fix when a patched version is within range
- [ ] unused code: knip (TypeScript/JavaScript); cargo-udeps (Rust) for unused dependencies
- [ ] duplicates: jscpd (language-neutral)
- [ ] complexity: lizard (language-neutral cyclomatic complexity and function length)

### Phase D: language-specific fixes

- [ ] Deterministic fixes that run the ecosystem's own command in the worktree: `pnpm dedupe`,
      `npm pkg set`, `bundle update --conservative`, `cargo update -p`
- [ ] Rules for tier-2 languages where their repositories ask for them

## Decisions left to the owner

- Whether local tools may be fetched on demand (`npx`, `uvx`) or must be installed beforehand.
- The license allow list's default.
