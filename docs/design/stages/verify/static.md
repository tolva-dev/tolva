# Static methods

Methods that judge a change without running the application. They run as PR CI jobs, publish
results in the formats of the [CI contract](../../interfaces/ci-contract.md), and are the cheapest,
most reproducible evidence Verify has.

## Well-formed

| Method          | Example tools                   | Fails when                                  |
| --------------- | ------------------------------- | ------------------------------------------- |
| Format          | Prettier, Biome, rustfmt, gofmt | Files differ from formatter output          |
| Lint            | ESLint, Ruff, RuboCop, clippy   | New errors on changed lines                 |
| Type check      | tsc, mypy, pyright              | Any type error                              |
| Build           | The repository's build          | Build fails                                 |
| Generated files | Codegen, lockfile check         | Generated output or lockfile is out of date |

## Tests

| Method                    | Example tools                  | Fails when                                                              |
| ------------------------- | ------------------------------ | ----------------------------------------------------------------------- |
| Existing tests            | The repository's runner        | Any failure, reported as JUnit                                          |
| Patch coverage            | lcov diff against base         | Changed lines below the repository threshold                            |
| Mutation on changed lines | Stryker, mutmut, cargo-mutants | Surviving mutants: tests run the code but assert nothing about it       |
| Test tampering            | Diff analysis                  | Assertions removed or tests skipped in a change that is not about tests |

## Safety

| Method            | Example tools                        | Fails when                                                                     |
| ----------------- | ------------------------------------ | ------------------------------------------------------------------------------ |
| SAST              | CodeQL, Semgrep                      | New findings above a severity                                                  |
| Secrets           | gitleaks, GitHub secret scanning     | Any credential in the diff                                                     |
| Dependency review | Audit, OSV, dependency review action | New vulnerable, unmaintained, nonexistent, or wrongly licensed packages        |
| Supply chain      | Lockfile and registry checks         | Unexpected registry, install scripts, or a package name close to a popular one |

## Contracts

| Method             | Example tools                                    | Fails when                                              |
| ------------------ | ------------------------------------------------ | ------------------------------------------------------- |
| Public API diff    | API Extractor, cargo-semver-checks, buf breaking | Breaking change without a major version or a Build spec |
| Schema diff        | OpenAPI and GraphQL diff                         | Breaking change to an external schema                   |
| Migration safety   | squawk, strong_migrations                        | Locking or destructive migration without a plan         |
| Architecture rules | dependency-cruiser, import boundaries            | Forbidden dependency between modules                    |

## Budgets

| Method                | Example tools                    | Fails when                                          |
| --------------------- | -------------------------------- | --------------------------------------------------- |
| Diff budget           | Diff statistics                  | Product code changed exceeds what its origin allows |
| Bundle or binary size | size-limit, bloaty               | Size grows past the budget                          |
| Benchmarks            | The repository's benchmark suite | Regression beyond noise on tracked benchmarks       |
| Protected paths       | CODEOWNERS, path rules           | Changes to paths policy reserves for people         |

## Notes

- Static methods judge **new** findings on changed lines; existing findings are Improve signals.
  The same [module](../../interfaces/modules.md) rules serve both, so adding a module adds a Verify
  check and an Improve source at once.
- A method the repository cannot run yet is a conformance signal for Improve, not a failure.
