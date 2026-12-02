# Support

What tolva checks today, for which ecosystems, and which tools it works with. The plan for what
comes next is in [modules-and-tools.md](plan/modules-and-tools.md); ideas not yet planned are in the
[module catalog](design/stages/improve/catalog.md). How new forges, CI services, agents, and
ecosystems plug in is in [providers.md](design/interfaces/providers.md).

✅ supported · 🟡 partial · ⬜ planned · — not applicable

## Ecosystems

Language-neutral rules (workflows, CI configs, containers, documentation, secrets, community files,
and the standard reports below) work for every repository. This table shows what depends on the
ecosystem.

| Ecosystem             | Detected | Runtime end of life | Lockfile           | Dependabot coverage | Linter config | Type rules | Dependency review | Gate workflow                  |
| --------------------- | -------- | ------------------- | ------------------ | ------------------- | ------------- | ---------- | ----------------- | ------------------------------ |
| JavaScript/TypeScript | ✅       | ✅ Node.js          | ✅ pnpm, npm, yarn | ✅                  | ✅            | ✅ TS      | ✅ npm            | ✅ vitest                      |
| Python                | ✅       | ✅                  | ⬜                 | ✅ pip, uv          | ✅            | ✅         | ✅ PyPI           | ✅ pytest                      |
| Java/Kotlin           | ✅       | 🟡 non-LTS Java     | ⬜                 | ✅ Gradle, Maven    | ⬜            | ⬜         | ✅ Maven Central  | ✅ Gradle, Maven               |
| Go                    | ✅       | ✅                  | ⬜                 | ✅                  | ✅            | —          | ✅ module proxy   | ✅                             |
| Rust                  | ✅       | —                   | ✅ Cargo           | ✅                  | — (clippy)    | —          | ✅ crates.io      | ✅                             |
| C#/.NET               | ✅       | ✅                  | ⬜                 | ✅                  | ⬜            | ⬜         | ✅ NuGet          | ✅                             |
| PHP                   | ✅       | ✅                  | ⬜                 | ✅                  | ⬜            | ⬜         | ✅ Packagist      | ✅ PHPUnit                     |
| Ruby                  | ✅       | ✅                  | ⬜                 | ✅                  | ✅            | —          | ✅ RubyGems       | ✅ RSpec                       |
| Swift                 | ✅       | —                   | ✅ SwiftPM         | ✅                  | ✅ SwiftLint  | ⬜         | ⬜                | ✅ `swift test`                |
| Dart/Flutter          | ✅       | —                   | ⬜                 | ✅ pub              | ✅            | ⬜         | ⬜                | ✅ `dart test`, `flutter test` |
| Elixir                | ✅       | ⬜                  | ✅ Mix             | ✅                  | ✅ Credo      | —          | ⬜                | ✅ ExUnit                      |
| Scala                 | ✅       | —                   | ⬜                 | —                   | ⬜            | ⬜         | ⬜                | ⬜                             |
| C/C++                 | ✅       | —                   | —                  | ⬜                  | ⬜            | —          | ⬜                | ⬜                             |
| Docker                | ✅       | —                   | —                  | ✅                  | —             | —          | ✅ registry API   | —                              |
| Shell                 | ✅       | —                   | —                  | —                   | —             | —          | —                 | —                              |
| GitHub Actions        | ✅       | —                   | —                  | ✅                  | —             | —          | ✅                | —                              |
| Others                | —        | via plugins         | —                  | —                   | —             | —          | —                 | via plugins                    |

- **Detected**: tolva recognizes the language from marker files, so rules that apply to it turn on.
  Shell is `.sh`, `.bash`, and `.zsh` files, or extensionless files whose first line is a shell
  shebang (`sh`, `bash`, `zsh`, `dash`, `ksh`; up to 200 files are read). It turns on `shell`;
  `complexity` and `vulnerabilities` do not count it as a language.
- **Runtime end of life**: version files, `.tool-versions`, setup actions, CircleCI images, and
  Dockerfiles. Java judges only non-LTS releases, since LTS support depends on the vendor. Swift
  versions (`.swift-version`) are read but not judged, and Dart and Flutter are not read, because
  they publish no end-of-life dates.
- **Group C** (Swift, Dart/Flutter, Elixir, Scala, C/C++): Swift, Dart, and Elixir are detected
  from `Package.swift`, `pubspec.yaml`, and `mix.exs`, with a gate workflow; Scala (`build.sbt`)
  and C/C++ (`CMakeLists.txt`, `meson.build`) are detected only, which turns on the
  language-neutral modules.
- **Dependabot coverage**: `repository/uncovered-ecosystem` knows which `package-ecosystem` the
  detected package manager needs, Docker included when the repository has a Dockerfile.
- **Gate workflow**: `tolva init` writes the test steps that produce `tolva-tests` and
  `tolva-coverage` with the test runner and coverage tool the project already uses, and a comment
  naming the plugin, gem, or package to add for a report it cannot write yet.
- **Dependency review**: `stage:review` on Dependabot and Renovate pull requests reads the upstream
  diff, install-time code, and where the repository uses the package. npm uses `npm diff` and
  install scripts; Actions the forge's compare of the two tags. PyPI (requirements files, uv,
  Poetry, PDM, and Pipenv lockfiles), crates.io (`Cargo.lock`), the Go module proxy (`go.mod`),
  RubyGems (`Gemfile.lock`), Packagist (`composer.lock`), NuGet (`packages.lock.json` and
  `PackageReference`/`PackageVersion` versions in project and `.props` files), and Maven Central
  with Google's Maven repository as a fallback (`pom.xml` dependency, plugin, and parent versions;
  `gradle.lockfile`, version catalog, and build script coordinates) diff the two published
  archives, which tolva downloads over https and unpacks without running anything; jars are
  compared by their pom, resources, and a listing of classes, never decompiled. New `.pth` files,
  build scripts, native extensions, Composer plugins, MSBuild targets, install scripts, analyzers,
  and annotation processors are findings. Readers compare the whole base (merge base) and head
  files: lockfile entries are parsed (`Cargo.lock`, uv, Poetry, and PDM locks, `Gemfile.lock`
  specs, and `composer.lock`, `packages.lock.json`, and `Pipfile.lock` as JSON, `gradle.lockfile`
  lines), Maven `${property}` versions resolve from the pom's `<properties>`, Gradle catalog
  `version.ref` from `[versions]`, and MSBuild `$(Prop)` versions from the same file's properties.
  A property set in another file (a parent pom, `Directory.Build.props`) is not resolved, and
  Gradle build scripts and catalog `[plugins]` are read from the diff hunks only, as is any file
  when the whole files cannot be read. A dependency pull request with nothing tolva reads is
  skipped as "no supported dependency update found"; the check run's details list the readers.
  Docker images (Dockerfile `FROM` tags and digests, including stages and `ARG` defaults the
  diff shows, and compose `image:` lines) are compared through the registry HTTP API, anonymously on Docker Hub and ghcr.io:
  the linux/amd64 image's created date, platforms, user, entrypoint, environment, labels, and layer
  count and size. Images are never pulled or run. Usage is where the image appears in Dockerfiles,
  compose files, and workflow `container:` and `services:`.
- `notes/aging` reads comments in C-family, hash, SQL and Lua, Lisp, Erlang and TeX, and HTML and
  XML syntaxes, chosen by file extension, and dates them by blame, so it needs the git history.
- Local analysis tools run at the pinned version from the PATH, or through `uvx` (zizmor, ruff,
  Semgrep) when the owner sets `tools.fetch`; gitleaks, hadolint, actionlint, shellcheck, and
  golangci-lint are release binaries.
  Findings a built-in rule already reports are left out: `secrets/gitleaks` drops a line
  `secrets/committed` reported, `container/hadolint` drops DL3002, DL3006, and DL3007, and
  `workflows/zizmor` (`unpinned-uses`, `template-injection`) and `workflows/actionlint` (untrusted
  input in scripts) drop what the `actions/*` rules report. Signals are keyed by the text of their
  line (zizmor: their place in the YAML), not its number. `shell/shellcheck` applies shellcheck's
  own fix when it edits only the finding's line and the line has no tabs; other findings go to an
  agent. `lint/ruff` applies ruff's safe fixes, `lint/golangci-lint` a linter's one suggested fix,
  and `patterns/*` a Semgrep rule's `fix`, wherever the lines they edit are now.
- `lint/ruff` and `lint/golangci-lint` are fallbacks: each runs only when the `tolva-findings`
  SARIF has no finding of its tool, and `patterns/*` likewise leaves Semgrep to `sarif/*` when CI
  reports it. ruff reads the repository's configuration (TOML, no plugins); golangci-lint runs its
  default linters (errcheck, govet, ineffassign, staticcheck, unused) without the repository's
  configuration, which can load Go plugins, with the installed Go (`GOTOOLCHAIN=local`) and,
  unless the owner sets `tools.fetch`, only modules already in the cache (`GOPROXY=off`); a newer
  Go in go.mod, a missing module, or packages that do not type-check fail the provider. Semgrep runs only the
  repository's own rules (`.semgrep.yml`, `.semgrep/**/*.yml`), offline, and the module applies
  only where they exist.
- A local tool that crashes, times out, or writes no report skips only its provider and the rules
  that read it, listed under the module's skipped providers; the module's other rules still run
  (gitleaks failing leaves `secrets/committed` in place).
- `secrets/committed` reads every text file git would commit; `metrics/long-files` reads
  JavaScript/TypeScript, Python, Ruby, Rust, Go, Kotlin, Java, Scala, Swift, Dart, Elixir, and C/C++
  sources; `types/escapes` reads TypeScript and Python.

## Standard reports

Tools a repository already runs in CI feed tolva through four artifacts
([CI contract](design/interfaces/ci-contract.md)). Any tool that writes the format works.

| Artifact         | Format           | Status | Read by                                 | Typical producers                                                                                                                            |
| ---------------- | ---------------- | ------ | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `tolva-coverage` | lcov             | ✅     | `coverage/lines`, Verify patch coverage | vitest, jest, coverage.py, cargo-llvm-cov, JaCoCo                                                                                            |
| `tolva-coverage` | Cobertura XML    | ✅     | `coverage/lines`, Verify patch coverage | coverage.py, JaCoCo, coverlet, PHPUnit, gcovr                                                                                                |
| `tolva-coverage` | Go cover profile | ✅     | `coverage/lines`, Verify patch coverage | `go test -coverprofile`                                                                                                                      |
| `tolva-coverage` | JaCoCo XML       | ✅     | `coverage/lines`, Verify patch coverage | JaCoCo, Kover                                                                                                                                |
| `tolva-tests`    | JUnit XML        | ✅     | `tests/slow`, `tests/flaky`             | vitest, jest, pytest, nextest, gotestsum, Gradle                                                                                             |
| `tolva-findings` | SARIF            | ✅     | `sarif/security`, `sarif/findings`      | CodeQL, ESLint, RuboCop, clippy, ruff, Semgrep                                                                                               |
| `tolva-sbom`     | CycloneDX JSON   | ✅     | `licenses/*`                            | syft; license listings: `pnpm licenses list --json`, `cargo metadata`, `pip inspect`, Go module license files, Bundler's cached gem metadata |

## Tools and services

| Kind                | Tool or service               | Status | How tolva uses it                                                                                      |
| ------------------- | ----------------------------- | ------ | ------------------------------------------------------------------------------------------------------ |
| Forge               | GitHub                        | ✅     | Pull requests, statuses, reviews, merges                                                               |
| Forge identity      | GitHub App, user token        | ✅     | Acts as the app where installed ([guide](guides/github-app.md))                                        |
| Forge               | GitLab, Bitbucket             | ⬜     |                                                                                                        |
| CI                  | GitHub Actions                | ✅     | Gate action, workflow rules, artifacts                                                                 |
| CI                  | CircleCI                      | 🟡     | Config rules, artifacts (`store_artifacts`); no gate or workflow                                       |
| Dependency updates  | Dependabot, Renovate          | ✅     | Origin for land rules, dependency review, revise                                                       |
| External review     | CodeRabbit                    | ✅     | `review.code: [coderabbit]` reads its review into `tolva/review`                                       |
| External review     | Copilot code review, Greptile | 🟡     | `review.code: [copilot, greptile]`; from public formats, unconfirmed on real PRs                       |
| Coding agent        | Claude Code, Codex            | ✅     | Review, refutation, repairs, agent fixes                                                               |
| Notifications       | Webhook (JSON, HMAC), Slack   | ✅     | `operate:daemon` tells the owner about decisions ([how](design/interfaces/decisions.md#notifications)) |
| Notifications       | Email, desktop                | ⬜     |                                                                                                        |
| Local command       | git                           | ✅     | Required                                                                                               |
| Local command       | npm                           | ✅     | Dependency review (`npm view`, `npm diff`)                                                             |
| Local command       | Test runners with coverage    | ✅     | Re-measure coverage after an agent adds tests ([which](#coverage-re-measurement))                      |
| Local command       | pnpm, npm, cargo              | ✅     | Lockfile dedupe, sync, and vulnerability update fixes; skipped when the tool is missing                |
| Local command       | go, uv, composer              | ✅     | Lockfile sync and vulnerability update fixes; skipped when the tool is missing                         |
| Local analysis tool | lizard, jscpd, OSV-Scanner    | ✅     | Run by the tool runner at a pinned version (`complexity`, `duplicates`, `vulnerabilities`)             |
| Local analysis tool | knip                          | ✅     | `unused`, plugins off so no repository code runs; its configs and plugins are opt-in                   |
| Local analysis tool | cargo-machete                 | ✅     | `unused/dependency` for Cargo.toml; reads sources only, no opt-in                                      |
| Local analysis tool | gitleaks                      | ✅     | `secrets/gitleaks`, beyond the built-in token formats; redacted before it is cached                    |
| Local analysis tool | hadolint                      | ✅     | `container/hadolint` over every Dockerfile, with the repository's `.hadolint.yaml`                     |
| Local analysis tool | actionlint, zizmor            | ✅     | `workflows/actionlint`, `workflows/zizmor` (offline audits) over GitHub Actions workflows              |
| Local analysis tool | shellcheck                    | ✅     | `shell/shellcheck` over `.sh` and `.bash` scripts, with shellcheck's own fixes                         |
| Local analysis tool | Semgrep                       | ✅     | `patterns/*` with the repository's own rules, offline, with the rules' fixes; else SARIF               |
| Local analysis tool | ruff, golangci-lint           | ✅     | `lint/ruff`, `lint/golangci-lint` when CI publishes no SARIF of them, with the tools' safe fixes       |

### Coverage re-measurement

`stage:improve` accepts an agent's tests for `coverage/lines` after running the project's own test
runner with coverage in the fix worktree (agent environment, no forge credentials). A command
applies only when the project already uses the tool, and is skipped when its first executable is
missing. Files the run leaves in the worktree that git would commit are removed afterwards.

| Ecosystem  | Applies when                                                     | Runs                                                                                              |
| ---------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| JavaScript | vitest with a coverage provider, or jest; pnpm or npm lockfile   | `pnpm install --frozen-lockfile --ignore-scripts` (or `npm ci --ignore-scripts`), then the runner |
| Python     | pytest-cov is a dependency                                       | `python -m pytest --cov` (through `uv run --frozen` with uv); dependencies installed              |
| Go         | go.mod                                                           | `go test -coverprofile`, read as the Go cover profile format                                      |
| Rust       | Cargo.lock and cargo-llvm-cov installed                          | `cargo llvm-cov --locked --lcov`                                                                  |
| Gradle     | the wrapper and the jacoco plugin                                | `./gradlew test jacocoTestReport` with an init script that writes JaCoCo XML                      |
| Maven      | jacoco-maven-plugin in pom.xml (prepare-agent bound)             | `./mvnw` or `mvn test org.jacoco:jacoco-maven-plugin:report`, reports read from `target/`         |
| .NET       | a project references coverlet.collector                          | `dotnet test --collect:"XPlat Code Coverage"` (Cobertura)                                         |
| PHP        | PHPUnit with a source filter; pcov or Xdebug installed           | `composer install --no-scripts --no-plugins`, then PHPUnit `--coverage-cobertura`                 |
| Ruby       | RSpec with simplecov-lcov or simplecov-cobertura; gems installed | `bundle exec rspec`, reports read from `coverage/`                                                |

## Built-in rules

**Fix**: D deterministic (`tolva fix`, `tolva improve`), A agent with the rule's brief, R report only.

| Module          | Rule                                         | Aspect                 | Fix  | Needs                             |
| --------------- | -------------------------------------------- | ---------------------- | ---- | --------------------------------- |
| repository      | `repository/missing-license`                 | maintainability        | R    |                                   |
| repository      | `repository/missing-readme`                  | usability              | A    |                                   |
| repository      | `repository/uncovered-ecosystem`             | security               | D    |                                   |
| features        | `features/invalid-feature`                   | functional suitability | A    | `.tolva/features`                 |
| features        | `features/unbacked-invariant`                | functional suitability | A    | `.tolva/features`                 |
| actions         | `actions/unpinned-action`                    | security               | D    | GitHub Actions                    |
| actions         | `actions/missing-permissions`                | security               | A    | GitHub Actions                    |
| actions         | `actions/pull-request-target-checkout`       | security               | A    | GitHub Actions                    |
| actions         | `actions/expression-injection`               | security               | A    | GitHub Actions                    |
| actions         | `actions/missing-timeout`                    | reliability            | A    | GitHub Actions                    |
| circleci        | `ci/circleci-legacy-config`                  | reliability            | A    | CircleCI                          |
| ci              | `ci/deprecated-workflow-command`             | reliability            | D    | GitHub Actions                    |
| ci              | `ci/retired-runner`                          | reliability            | D    | GitHub Actions                    |
| coverage        | `coverage/lines`                             | maintainability        | A    | `tolva-coverage`                  |
| types           | `types/escapes`                              | maintainability        | A    | TypeScript or Python              |
| types           | `types/strict-off`                           | maintainability        | A    | TypeScript                        |
| metrics         | `metrics/long-files`                         | maintainability        | A    |                                   |
| notes           | `notes/aging`                                | maintainability        | R, A | git history                       |
| docs            | `docs/broken-link`                           | usability              | A    |                                   |
| docs            | `docs/readme-sections`                       | usability              | A    |                                   |
| runtime         | `runtime/end-of-life`                        | security               | A    |                                   |
| container       | `container/unpinned-base-image`              | reliability            | A    | Dockerfile                        |
| container       | `container/root-user`                        | security               | A    | Dockerfile                        |
| container       | `container/hadolint`                         | reliability            | A    | hadolint 2.15.1, Dockerfile       |
| workflows       | `workflows/actionlint`                       | reliability            | A    | actionlint 1.7.12, GitHub Actions |
| workflows       | `workflows/zizmor`                           | security               | A    | zizmor 1.33.1, GitHub Actions     |
| shell           | `shell/shellcheck`                           | reliability            | D, A | shellcheck 0.11.0, shell scripts  |
| lint            | `lint/ruff`                                  | maintainability        | D, A | ruff 0.17.6, Python               |
| lint            | `lint/golangci-lint`                         | maintainability        | D, A | golangci-lint 2.15.0, Go          |
| patterns        | `patterns/security`                          | security               | D, A | Semgrep 1.187.0, Semgrep rules    |
| patterns        | `patterns/findings`                          | maintainability        | D, A | Semgrep 1.187.0, Semgrep rules    |
| manifest        | `manifest/missing-license`                   | compatibility          | D    | package.json                      |
| manifest        | `manifest/no-linter`                         | maintainability        | A    |                                   |
| manifest        | `manifest/no-test-script`                    | reliability            | A    | package.json                      |
| lockfile        | `lockfile/duplicate-versions`                | performance efficiency | D    | npm, pnpm, Cargo (yarn: R)        |
| duplicates      | `duplicates/block`                           | maintainability        | A    | jscpd                             |
| unused          | `unused/file`, `unused/export`               | maintainability        | A    | knip                              |
| unused          | `unused/dependency`, `unused/dev-dependency` | maintainability        | D    | knip; npm, pnpm (yarn: R)         |
| unused          | `unused/dependency` (Cargo.toml)             | maintainability        | D    | cargo-machete; Cargo              |
| tests           | `tests/slow`                                 | performance efficiency | A    | `tolva-tests`                     |
| tests           | `tests/flaky`                                | reliability            | A    | `tolva-tests`                     |
| sarif           | `sarif/security`                             | security               | A    | `tolva-findings`                  |
| sarif           | `sarif/findings`                             | maintainability        | A    | `tolva-findings`                  |
| secrets         | `secrets/committed`                          | security               | R    |                                   |
| secrets         | `secrets/gitleaks`                           | security               | R    | gitleaks 8.30.1                   |
| vulnerabilities | `vulnerabilities/vulnerable-dependency`      | security               | D, A | OSV-Scanner 2.7.1, a lockfile     |

`vulnerabilities/vulnerable-dependency` updates a fixed version within the caret range of the locked
one with the package manager's own command, which runs no repository code: pnpm and npm
(`--lockfile-only`/`--package-lock-only`, `--ignore-scripts`), Cargo (`cargo update --precise`),
Go (`go get <module>@<version>`, `go mod tidy`; module commands never build), uv
(`uv lock --upgrade-package <name>==<version> --no-build`), and Composer
(`composer update <name>:<version> --no-install --no-scripts --no-plugins`). The rest go to an
agent: yarn runs the release the repository commits (`yarn-path`, `yarnPath`), Bundler evaluates
the Gemfile, Poetry cannot pin a version and builds path dependencies, and NuGet's
`packages.lock.json` is rewritten only by a restore, which runs the repository's MSBuild targets.
The same commands sync the lockfile after a manifest edit (`go mod tidy`, `uv lock --no-build`,
`composer update --lock`).
| community | `community/*` (5 files) | usability | A | a license file |
| licenses | `licenses/not-allowed` | compatibility | R | `tolva-sbom` |
| licenses | `licenses/unknown` | compatibility | R, A | `tolva-sbom` |

`tolva repo:modules` prints the same list for a repository, with whether each module applies.
Repositories add their own rules through [plugins and pattern rules](design/interfaces/modules.md#plugins).
To support another language, CI service, forge, agent, reviewer, update bot, or report format, write
a plugin: the [plugin guide](guides/plugins.md) has an example for each.

## Status

What each part of tolva does today, with the issue that tracks what is left.

### Stages and work types

- [Layered prompts](design/work/tasks.md#prompt-layers) (#316): prompts from task kinds and layers.
- [Classification](design/work/classification.md) (#318): a work type per work, deterministic first; it calls
  `recipeFor`. Verify and Review classify pull requests ([pull requests](design/work/classification.md#pull-requests), #331);
  Improve does not classify.
- [Attempts](design/work/attempts.md) (#319): retry, best-of-N, and panels.
- [Configuration](design/work/configuration.md) (#320): guidance, agents, attempts, budgets, and diff limits per
  work type from the base branch and the owner config.

### Verify methods

Which Verify methods run today is listed here.

### Not yet

What is designed but not built yet is listed here.

## CI artifacts

Which CI artifacts each ecosystem produces is listed here.
