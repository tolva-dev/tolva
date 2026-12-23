# Support

What tolva checks today, for which ecosystems, and which tools it works with. What is not built
yet is under [Status](#status); ideas not yet planned are in the
[module catalog](design/stages/improve/catalog.md). How new forges, CI services, agents, and
ecosystems plug in is in [providers.md](design/interfaces/providers.md).

✅ supported · 🟡 partial · ⬜ planned · — not applicable

## Ecosystems

Language-neutral rules (workflows, CI configs, containers, documentation, secrets, community files,
and the standard reports below) work for every repository. This table shows what depends on the
ecosystem.

| Ecosystem             | Detected | Runtime end of life | Lockfile           | Dependabot coverage  | Linter config | Type rules                      | Dependency review           | Gate workflow                  |
| --------------------- | -------- | ------------------- | ------------------ | -------------------- | ------------- | ------------------------------- | --------------------------- | ------------------------------ |
| JavaScript/TypeScript | ✅       | ✅ Node.js          | ✅ pnpm, npm, yarn | ✅                   | ✅            | ✅ TS                           | ✅ npm                      | ✅ vitest                      |
| Python                | ✅       | ✅                  | ✅                 | ✅ pip, uv           | ✅            | ✅                              | ✅ PyPI                     | ✅ pytest                      |
| Java/Kotlin           | ✅       | ✅ Java             | ✅ Gradle          | ✅ Gradle, Maven     | ✅            | ✅ warnings as errors           | ✅ Maven Central            | ✅ Gradle, Maven               |
| Go                    | ✅       | ✅                  | ✅                 | ✅                   | ✅            | —                               | ✅ module proxy             | ✅                             |
| Rust                  | ✅       | —                   | ✅ Cargo           | ✅                   | — (clippy)    | —                               | ✅ crates.io                | ✅                             |
| C#/.NET               | ✅       | ✅                  | ✅ NuGet           | ✅                   | ✅ analyzers  | ✅ Nullable, warnings as errors | ✅ NuGet                    | ✅                             |
| PHP                   | ✅       | ✅                  | ✅ Composer        | ✅                   | ✅            | ✅ PHPStan, Psalm level         | ✅ Packagist                | ✅ PHPUnit                     |
| Ruby                  | ✅       | ✅                  | ✅ Bundler         | ✅                   | ✅            | —                               | ✅ RubyGems                 | ✅ RSpec                       |
| Swift                 | ✅       | —                   | ✅ SwiftPM         | ✅                   | ✅ SwiftLint  | ✅ strict concurrency           | ✅ SwiftPM                  | ✅ `swift test`                |
| Dart/Flutter          | ✅       | —                   | ✅ pub             | ✅ pub               | ✅            | ✅ strict modes                 | ✅ pub.dev                  | ✅ `dart test`, `flutter test` |
| Elixir                | ✅       | ✅ Elixir, Erlang   | ✅ Mix             | ✅                   | ✅ Credo      | —                               | ✅ hex.pm                   | ✅ ExUnit                      |
| Scala                 | ✅       | —                   | ✅ sbt             | —                    | ✅            | ✅ fatal warnings               | ✅ sbt                      | ✅ sbt, scoverage              |
| C/C++                 | ✅       | —                   | —                  | ✅ vcpkg, submodules | ✅            | —                               | ✅ vcpkg, Conan, submodules | ✅ CMake, gcovr                |
| Docker                | ✅       | —                   | —                  | ✅                   | —             | —                               | ✅ registry API             | —                              |
| Shell                 | ✅       | —                   | —                  | —                    | —             | —                               | —                           | —                              |
| GitHub Actions        | ✅       | —                   | —                  | ✅                   | —             | —                               | ✅                          | —                              |
| Others                | —        | via plugins         | —                  | —                    | —             | —                               | —                           | via plugins                    |

- **Detected**: tolva recognizes the language from marker files, so rules that apply to it turn on.
  Shell is `.sh`, `.bash`, and `.zsh` files, or extensionless files whose first line is a shell
  shebang (`sh`, `bash`, `zsh`, `dash`, `ksh`; up to 200 files are read). It turns on `shell`;
  `complexity` and `vulnerabilities` do not count it as a language.
- **Runtime end of life**: version files, `.tool-versions`, setup actions, CircleCI, GitLab CI,
  and Bitbucket Pipelines images, and Dockerfiles. Java LTS lines are judged by Eclipse Temurin's support dates, the vendor-neutral
  Adoptium build; other Java releases end when the next one ships. Elixir (`elixir-version`,
  `elixir` and `hexpm/elixir` images) and Erlang/OTP (`otp-version`, `erlang` images) are read from
  `.tool-versions`, setup-beam inputs, and images. Swift versions (`.swift-version`) are read but
  not judged, and Dart and Flutter are not read, because they publish no end-of-life dates.
- **Group C** (Swift, Dart/Flutter, Elixir, Scala, C/C++): detected from `Package.swift`,
  `pubspec.yaml`, `mix.exs`, `build.sbt`, and `CMakeLists.txt` or `meson.build`, with their linter
  configuration (and Scala's compiler settings) read. The C/C++ gate workflow is for CMake: a Debug
  build with `--coverage` (through the runner's vcpkg when `vcpkg.json` exists), CTest writing
  JUnit, and gcovr writing Cobertura; meson builds get none. The Scala gate workflow runs
  `sbt test`, with `coverage ... coverageAggregate` and its Cobertura report when `project/*.sbt`
  adds sbt-scoverage.
- **Lockfile**: the `lockfile` module reads the lockfile at the root (`lockfile/duplicate-versions`,
  `deps/*`) and checks it against the manifests, statically: `lockfile/missing` where the manifests
  call for one and `lockfile/out-of-date` for a declared dependency it does not lock. A lockfile is
  called for by a go.mod that requires modules (`go.sum`), a pyproject.toml with `[tool.poetry]` or
  `[tool.uv]` and dependencies, a Pipfile with packages, a `project` composer.json, a Gemfile
  without a root gemspec, a `publish_to: none` pubspec.yaml, a project that sets
  `RestorePackagesWithLockFile` (itself or in the nearest `Directory.Build.props`; beside each
  project), a root Gradle build that calls `lockAllConfigurations()`, and an sbt build with the
  sbt-dependency-lock plugin (`build.sbt.lock`). Libraries are not asked for one, since the
  applications that install them pick the versions. Out of date compares names: go.mod
  requirements without a `/go.mod` checksum (replaced modules aside), pyproject.toml and Pipfile
  dependencies, `require` and `require-dev`, Gemfile `gem` lines against `DEPENDENCIES`, pubspec
  `dependencies` and `dev_dependencies`, root project `PackageReference`s against `Direct`
  entries, and literal Gradle and sbt coordinates of the root build. Maven has no lockfile. JavaScript,
  Rust, Swift, and Elixir lockfiles are read for duplicates and counts only.
- **Linter config**: `manifest/no-linter` looks for each language's linter configuration files
  anywhere in the repository, or settings kept in another file. Java and Kotlin share one entry:
  Checkstyle, PMD, SpotBugs, and detekt files, a Gradle or Maven build file (or version catalog)
  naming Spotless, Checkstyle, PMD, SpotBugs, detekt, ktlint, ktfmt, or Error Prone, or ktlint
  settings in `.editorconfig`. C# counts Roslyn analyzers configured beyond the SDK defaults:
  `dotnet_diagnostic` severities in `.editorconfig`, a global config or rule set, StyleCop or
  CSharpier settings, `AnalysisLevel`, `AnalysisMode`, or `EnforceCodeStyleInBuild` in MSBuild
  files, or an analyzer package (F# counts FSharpLint and Fantomas). PHP counts PHP_CodeSniffer,
  PHP-CS-Fixer, PHPStan, Psalm, Easy Coding Standard, Pint, and PHPMD files, or one of them required
  in composer.json. Scala counts scalafmt, scalafix, and Scalastyle files or WartRemover in the sbt
  build; C/C++ `.clang-tidy`, `.clang-format`, and `CPPLINT.cfg`, or CMake's `CMAKE_<LANG>_CLANG_TIDY`,
  `_CPPCHECK`, or `_CPPLINT`.
- **Type rules**: `types/escapes` counts escapes in TypeScript and Python. `types/strict-off` reads
  compiler and checker settings from configuration files, never by building, and reports what is
  off, one finding per file and setting; a setting tolva cannot see (a base config, a parent pom,
  an included option set, a value built from properties) is left alone. TypeScript: `strict` in
  the root tsconfig. Java/Kotlin: javac's `-Werror` or Maven's `failOnWarning`, or Kotlin's
  `allWarningsAsErrors`, in any Gradle or Maven build file, reported on the root build file. C#:
  per SDK-style project, `<Nullable>enable</Nullable>` (when its target frameworks or `LangVersion`
  have nullable reference types) and `<TreatWarningsAsErrors>true`, in the project or a
  `Directory.Build` file above it; a `-warnaserror` passed only in CI is not seen. PHP: a root
  PHPStan `level` below 5 or Psalm `errorLevel` above 4, or no PHPStan or Psalm at all. Swift:
  complete concurrency checking in Package.swift (the Swift 6 language mode, or the
  `StrictConcurrency` feature or flag under older tools). Dart: `strict-casts`, `strict-inference`,
  and `strict-raw-types` in analysis_options.yaml. Scala: `-Xfatal-warnings` or `-Werror` in the
  sbt build, or sbt-tpolecat.
- **Dependabot coverage**: `repository/uncovered-ecosystem` knows which `package-ecosystem` the
  detected package manager needs, Docker included when the repository has a Dockerfile, `vcpkg`
  when it has `vcpkg.json`, and `gitsubmodule` when it has `.gitmodules` (in any language).
  Dependabot does not update sbt or Conan, so they are not expected.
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
- **Dependency review, group C**: these also diff two downloaded archives and run nothing in them.
  SwiftPM pins in `Package.resolved` (named by repository, `github.com/owner/name`) compare the
  GitHub archives of the two tags, with or without a `v`; a new package plugin or binary target in
  `Package.swift` is a finding. pub.dev packages in `pubspec.lock` (hosted ones only) and hex.pm
  packages in `mix.lock` (not private organizations) compare the registry archives, checked
  against the SHA-256 the registry lists; a new Dart build hook (`hook/build.dart`) or a new
  native build in a Hex package (a `Makefile`, `CMakeLists.txt`, or Rustler crate) is a finding,
  and retracted or retired versions, SDK or Elixir requirement changes, and new dependencies or
  build tools are noted. sbt coordinates in `*.sbt` and `project/*.scala` (inline or a `val` of the
  same file) compare like Maven Central, a cross-built `%%` library as the first of `_3`, `_2.13`,
  and `_2.12` the new version exists for, and `addSbtPlugin` as `_2.12_1.0`; sbt updates come from
  Renovate, since Dependabot does not read sbt. vcpkg's `builtin-baseline` in `vcpkg.json` lists
  the manifest's ports whose version the new baseline changes and diffs their `portfile.cmake`
  and port `vcpkg.json` (ten ports at most); `overrides` and `version>=` changes are not read.
  Conan references in `conanfile.txt`, `conanfile.py`, and `conan.lock` compare the upstream
  source archives (tar.gz or zip) that ConanCenter's recipe lists, checked against its SHA-256;
  other remotes are not read. A git submodule moved to another commit compares the GitHub
  archives of the two commits, its URL read from `.gitmodules` at the head.
- `notes/aging` reads comments in C-family, hash, SQL and Lua, Lisp, Erlang and TeX, and HTML and
  XML syntaxes, chosen by file extension, and dates them by blame, so it needs the git history.
- Local analysis tools run at the pinned version from the PATH, or through `uvx` (zizmor, ruff,
  Semgrep) when the owner sets `tools.fetch`; gitleaks, hadolint, actionlint, shellcheck, and
  golangci-lint are release binaries.
  Findings a built-in rule already reports are left out: `secrets/gitleaks` drops a line
  `secrets/committed` reported, `container/hadolint` drops DL3002, DL3006, and DL3007, and
  `workflows/zizmor` (`unpinned-uses`, `template-injection`) and `workflows/actionlint` (untrusted
  input in scripts) drop what the `actions/*` rules report. Signals are keyed by the text of their
  line (zizmor: their place in the YAML, with each step named by its id, name, action, or
  script digest rather than its index), not its number. zizmor reads the repository's `zizmor.yml`. `shell/shellcheck` applies shellcheck's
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

Tools a repository already runs in CI feed tolva through five artifacts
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
| `tolva-bench`    | tolva-bench JSON | ✅     | `bench/*`, Verify `bench/regression`    | any benchmark harness, converted; tolva's own engine bench job (`scripts/bench-engine.ts`)                                                   |

## Producers

`tolva measure` runs or collects every producer into a measurement bundle that `stage:verify`,
`quality:check`, and `quality:record` read with `--bundle`
([CI contract](design/interfaces/ci-contract.md#producers)). `stage:verify` reads the merge base's
bundle from its CI; on GitHub Actions it waits up to `--base-wait` seconds for a base run still in
progress, and the report says where the base's artifact indicators came from.

| Producer                   | Side       | Artifact         | Status | Where it comes from                                                                                             |
| -------------------------- | ---------- | ---------------- | ------ | --------------------------------------------------------------------------------------------------------------- |
| `tests`                    | repository | `tolva-tests`    | ✅     | the ecosystem's `init` CI steps (JUnit), or `--artifacts`                                                       |
| `coverage`                 | repository | `tolva-coverage` | ✅     | the ecosystem's `init` CI steps (lcov or Cobertura), or `--artifacts`                                           |
| `sbom`                     | repository | `tolva-sbom`     | ✅     | syft or the ecosystem's license listing step, or `--artifacts`                                                  |
| `findings`                 | repository | `tolva-findings` | ✅     | the repository's own SARIF steps, passed to the measure step                                                    |
| `tolva-metrics`            | tolva      | `tolva-tools`    | ✅     | the engine's size, complexity, documentation, and smells run                                                    |
| `tolva-metrics:history`    | tolva      | `tolva-tools`    | ✅     | the engine's hotspots from history                                                                              |
| `tolva-metrics:duplicates` | tolva      | `tolva-tools`    | ✅     | the engine's duplicate blocks                                                                                   |
| `tolva-metrics:graph`      | tolva      | `tolva-tools`    | ✅     | the engine's module graph                                                                                       |
| `tolva-metrics:api`        | tolva      | `tolva-tools`    | ✅     | the engine's exported API, which Verify diffs between base and head                                             |
| `tolva-metrics:behavior`   | tolva      | `tolva-tools`    | ✅     | the engine's entry points and test names, the gains Verify's trade-off compares between base and head           |
| pinned local tools         | tolva      | `tolva-tools`    | ✅     | one per tool the modules require (see below), at its pinned version                                             |
| `bench`                    | repository | `tolva-bench`    | ✅     | the repository's benchmark harness (`reports/bench.json`, the measure action's `bench` input, or `--artifacts`) |

## Tools and services

| Kind                | Tool or service               | Status | How tolva uses it                                                                                                                                                                       |
| ------------------- | ----------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Forge               | GitHub                        | ✅     | Pull requests, statuses, reviews, merges                                                                                                                                                |
| Forge identity      | GitHub App, user token        | ✅     | Acts as the app where installed ([guide](guides/github-app.md))                                                                                                                         |
| Forge               | GitLab                        | ✅     | Merge requests, notes, statuses, approvals, merges; webhooks (`--webhook`), a separate answer token, clones from its instance                                                           |
| Forge identity      | GitLab access token           | ✅     | Personal, group, or project token; gitlab.com and self-managed                                                                                                                          |
| Forge               | Bitbucket Cloud               | 🟡     | Pull requests, comments, statuses, approvals, merges; labels in descriptions; no branch update or head-pinned merge                                                                     |
| Forge identity      | Bitbucket token               | 🟡     | Access token, or API token or app password with its account; bitbucket.org only                                                                                                         |
| CI                  | GitHub Actions                | ✅     | Gate action, workflow rules, artifacts, failing job logs for Revise                                                                                                                     |
| CI                  | CircleCI                      | ✅     | Gate job, generated config (`.circleci/tolva.yml`), config rules, artifacts (`store_artifacts`)                                                                                         |
| CI                  | GitLab CI                     | ✅     | Gate jobs, generated pipeline (`.gitlab/ci/tolva.yml`), config rules, artifacts (job archives), failing job traces for Revise                                                           |
| CI                  | Bitbucket Pipelines           | ✅     | Gate steps, generated config (`.bitbucket/tolva-pipelines.yml`), config rules, artifacts (Downloads archive)                                                                            |
| Dependency updates  | Dependabot, Renovate          | ✅     | Origin for land rules, dependency review, revise                                                                                                                                        |
| External review     | CodeRabbit                    | ✅     | `review.code: [coderabbit]` reads its review into `tolva/review`                                                                                                                        |
| External review     | Copilot code review, Greptile | 🟡     | `review.code: [copilot, greptile]`; from public formats, unconfirmed on real PRs                                                                                                        |
| Coding agent        | Claude Code, Codex            | ✅     | Review, refutation, repairs, agent fixes; usage per call (tokens, cache, model; cost from Claude Code only); billing mode, plan, and rate-limit windows per call; subscription ceilings |
| Notifications       | Webhook (JSON, HMAC), Slack   | ✅     | `operate:daemon` tells the owner about decisions ([how](design/interfaces/decisions.md#notifications))                                                                                  |
| Notifications       | Email, desktop                | ✅     | SMTP over TLS or STARTTLS, paced; a desktop toast (notify-send, osascript, PowerShell, WSL)                                                                                             |
| Service manager     | systemd (user), launchd       | ✅     | `operate:daemon --install-service` writes a user unit that restarts the daemon on failure; secrets stay in an env file                                                                  |
| Local command       | git                           | ✅     | Required                                                                                                                                                                                |
| Local command       | npm                           | ✅     | Dependency review (`npm view`, `npm diff`)                                                                                                                                              |
| Local command       | Test runners with coverage    | ✅     | Re-measure coverage after an agent adds tests ([which](#coverage-re-measurement))                                                                                                       |
| Local command       | pnpm, npm, cargo              | ✅     | Lockfile dedupe, sync, and vulnerability update fixes; skipped when the tool is missing                                                                                                 |
| Local command       | go, uv, composer              | ✅     | Lockfile sync and vulnerability update fixes; skipped when the tool is missing                                                                                                          |
| Local analysis tool | tolva-metrics                 | ✅     | tolva's own engine: the platform's npm package once released, the PATH, or WASI; see its design                                                                                         |
| Local analysis tool | lizard, jscpd, OSV-Scanner    | ✅     | Run by the tool runner at a pinned version (`complexity`, `duplicates`, `vulnerabilities`)                                                                                              |
| Local analysis tool | knip                          | ✅     | `unused`, plugins off so no repository code runs; its configs and plugins are opt-in                                                                                                    |
| Local analysis tool | cargo-machete                 | ✅     | `unused/dependency` for Cargo.toml; reads sources only, no opt-in                                                                                                                       |
| Local analysis tool | gitleaks                      | ✅     | `secrets/gitleaks`, beyond the built-in token formats; redacted before it is cached                                                                                                     |
| Local analysis tool | hadolint                      | ✅     | `container/hadolint` over every Dockerfile, with the repository's `.hadolint.yaml`                                                                                                      |
| Local analysis tool | actionlint, zizmor            | ✅     | `workflows/actionlint`, `workflows/zizmor` (offline audits) over GitHub Actions workflows                                                                                               |
| Local analysis tool | shellcheck                    | ✅     | `shell/shellcheck` over `.sh` and `.bash` scripts, with shellcheck's own fixes                                                                                                          |
| Local analysis tool | Semgrep                       | ✅     | `patterns/*` with the repository's own rules, offline, with the rules' fixes; else SARIF                                                                                                |
| Local analysis tool | ruff, golangci-lint           | ✅     | `lint/ruff`, `lint/golangci-lint` from the Python and Go ecosystems when CI publishes no SARIF of them                                                                                  |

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

| Module              | Rule                                         | Aspect                 | Fix  | Needs                                  |
| ------------------- | -------------------------------------------- | ---------------------- | ---- | -------------------------------------- |
| repository          | `repository/missing-license`                 | maintainability        | R    |                                        |
| repository          | `repository/missing-readme`                  | usability              | A    |                                        |
| repository          | `repository/uncovered-ecosystem`             | security               | D    |                                        |
| features            | `features/invalid-feature`                   | functional suitability | A    | `.tolva/features`                      |
| features            | `features/unbacked-invariant`                | functional suitability | A    | `.tolva/features`                      |
| actions             | `actions/unpinned-action`                    | security               | D    | GitHub Actions                         |
| actions             | `actions/missing-permissions`                | security               | A    | GitHub Actions                         |
| actions             | `actions/pull-request-target-checkout`       | security               | A    | GitHub Actions                         |
| actions             | `actions/expression-injection`               | security               | A    | GitHub Actions                         |
| actions             | `actions/missing-timeout`                    | reliability            | A    | GitHub Actions                         |
| circleci            | `ci/circleci-legacy-config`                  | reliability            | A    | CircleCI                               |
| gitlab-ci           | `ci/gitlab-unpinned-include`                 | security               | A    | GitLab CI                              |
| gitlab-ci           | `ci/gitlab-only-except`                      | maintainability        | A    | GitLab CI                              |
| bitbucket-pipelines | `ci/bitbucket-unpinned-image`                | security               | A    | Bitbucket Pipelines                    |
| bitbucket-pipelines | `ci/bitbucket-unpinned-pipe`                 | security               | A    | Bitbucket Pipelines                    |
| ci                  | `ci/deprecated-workflow-command`             | reliability            | D    | GitHub Actions                         |
| ci                  | `ci/retired-runner`                          | reliability            | D    | GitHub Actions                         |
| coverage            | `coverage/lines`                             | maintainability        | A    | `tolva-coverage`                       |
| bench               | `bench/result:<benchmark>`                   | performance efficiency | R    | `tolva-bench`                          |
| bench               | `bench/regression`                           | performance efficiency | A    | `tolva-bench` with a base              |
| bench               | `bench/slow`                                 | performance efficiency | A    | `tolva-bench`, `modules.bench.targets` |
| types               | `types/escapes`                              | maintainability        | A    | TypeScript or Python                   |
| types               | `types/strict-off`                           | maintainability        | A    | TypeScript, JVM, C#, PHP, Swift, Dart  |
| metrics             | `metrics/long-files`                         | maintainability        | A    |                                        |
| metrics             | `metrics/code-lines`, `metrics/files`        | maintainability        | R    | tolva-metrics                          |
| metrics             | `metrics/function-length-p90`                | maintainability        | R    | tolva-metrics                          |
| metrics             | `metrics/halstead-volume-total`              | maintainability        | R    | tolva-metrics                          |
| metrics             | `metrics/maintainability-avg`                | maintainability        | R    | tolva-metrics                          |
| metrics             | `metrics/churn-files`                        | maintainability        | R    | tolva-metrics, git history             |
| metrics             | `metrics/hotspot-top-score`                  | maintainability        | R    | tolva-metrics, git history             |
| notes               | `notes/aging`                                | maintainability        | R, A | git history                            |
| docs                | `docs/broken-link`                           | usability              | A    |                                        |
| docs                | `docs/readme-sections`                       | usability              | A    |                                        |
| docs                | `docs/comment-density`                       | maintainability        | R    | tolva-metrics                          |
| docs                | `docs/doc-coverage`                          | usability              | R    | tolva-metrics                          |
| runtime             | `runtime/end-of-life`                        | security               | A    |                                        |
| container           | `container/unpinned-base-image`              | reliability            | A    | Dockerfile                             |
| container           | `container/root-user`                        | security               | A    | Dockerfile                             |
| container           | `container/hadolint`                         | reliability            | A    | hadolint 2.15.1, Dockerfile            |
| workflows           | `workflows/actionlint`                       | reliability            | A    | actionlint 1.7.12, GitHub Actions      |
| workflows           | `workflows/zizmor`                           | security               | A    | zizmor 1.33.1, GitHub Actions          |
| shell               | `shell/shellcheck`                           | reliability            | D, A | shellcheck 0.11.0, shell scripts       |
| lint                | `lint/ruff`                                  | maintainability        | D, A | ruff 0.17.6, Python                    |
| lint                | `lint/golangci-lint`                         | maintainability        | D, A | golangci-lint 2.15.0, Go               |
| patterns            | `patterns/security`                          | security               | D, A | Semgrep 1.187.0, Semgrep rules         |
| patterns            | `patterns/findings`                          | maintainability        | D, A | Semgrep 1.187.0, Semgrep rules         |
| manifest            | `manifest/missing-license`                   | compatibility          | D    | package.json                           |
| manifest            | `manifest/no-linter`                         | maintainability        | A    |                                        |
| manifest            | `manifest/no-test-script`                    | reliability            | A    | package.json                           |
| lockfile            | `lockfile/missing`                           | reliability            | D    | go, uv, Composer (others: R)           |
| lockfile            | `lockfile/out-of-date`                       | reliability            | D    | go, uv, Composer (others: R)           |
| lockfile            | `lockfile/duplicate-versions`                | performance efficiency | D    | npm, pnpm, Cargo (yarn, uv, Poetry: R) |
| complexity          | `complexity/complex-function`                | maintainability        | A    | tolva-metrics or lizard                |
| complexity          | `complexity/long-function`                   | maintainability        | A    | tolva-metrics or lizard                |
| complexity          | `complexity/deep-nesting`                    | maintainability        | A    | tolva-metrics                          |
| complexity          | `complexity/cyclomatic-total`                | maintainability        | R    | tolva-metrics                          |
| complexity          | `complexity/cyclomatic-max`                  | maintainability        | R    | tolva-metrics                          |
| complexity          | `complexity/cognitive-total`                 | maintainability        | R    | tolva-metrics                          |
| complexity          | `complexity/nesting-max`                     | maintainability        | R    | tolva-metrics                          |
| complexity          | `complexity/params-max`                      | maintainability        | R    | tolva-metrics                          |
| duplicates          | `duplicates/block`                           | maintainability        | A    | tolva-metrics or jscpd                 |
| duplicates          | `duplicates/lines`, `duplicates/ratio`       | maintainability        | R    | tolva-metrics                          |
| architecture        | `architecture/dependency-cycle`              | maintainability        | A    | tolva-metrics                          |
| architecture        | `graph/cycles`, `graph/max-fan-out`          | maintainability        | R    | tolva-metrics                          |
| architecture        | `graph/avg-instability`                      | maintainability        | R    | tolva-metrics                          |
| architecture        | `api/exported-count`                         | maintainability        | R    | tolva-metrics                          |
| architecture        | `architecture/low-cohesion` (opt-in)         | maintainability        | A    | tolva-metrics                          |
| architecture        | `classes/count`, `classes/wmc-max`           | maintainability        | R    | tolva-metrics                          |
| architecture        | `classes/lcom4-max`, `classes/dit-max`       | maintainability        | R    | tolva-metrics                          |
| smells              | `smells/swallowed-exception`                 | reliability            | A    | tolva-metrics                          |
| smells              | `smells/flag-arguments`, `smells/god-file`   | maintainability        | A    | tolva-metrics                          |
| smells              | `security/eval-call`                         | security               | A    | tolva-metrics                          |
| smells              | `tests/focused`                              | reliability            | A    | tolva-metrics                          |
| smells              | `tests/long-test`                            | maintainability        | A    | tolva-metrics                          |
| smells              | `smells/empty-catch`, `smells/catch-all`     | reliability            | R    | tolva-metrics                          |
| smells              | `smells/magic-numbers` and the other counts  | maintainability        | R    | tolva-metrics                          |
| smells              | `security/dynamic-eval`, `dynamic-import`    | security               | R    | tolva-metrics                          |
| smells              | `tests/no-assertion`, `tests/skipped`        | maintainability        | R    | tolva-metrics                          |
| smells              | `tests/sleep`, `tests/conditional`           | maintainability        | R    | tolva-metrics                          |
| unused              | `unused/file`, `unused/export`               | maintainability        | A    | knip                                   |
| unused              | `unused/dependency`, `unused/dev-dependency` | maintainability        | D    | knip; npm, pnpm (yarn: R)              |
| unused              | `unused/dependency` (Cargo.toml)             | maintainability        | D    | cargo-machete; Cargo                   |
| tests               | `tests/slow`                                 | performance efficiency | A    | `tolva-tests`                          |
| tests               | `tests/flaky`                                | reliability            | A    | `tolva-tests`                          |
| sarif               | `sarif/security`                             | security               | A    | `tolva-findings`                       |
| sarif               | `sarif/findings`                             | maintainability        | A    | `tolva-findings`                       |
| secrets             | `secrets/committed`                          | security               | R    |                                        |
| secrets             | `secrets/gitleaks`                           | security               | R    | gitleaks 8.30.1                        |
| vulnerabilities     | `vulnerabilities/vulnerable-dependency`      | security               | D, A | OSV-Scanner 2.7.1, a lockfile          |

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

`lockfile/duplicate-versions` groups versions within one compatible range (the major, or the minor
below 1.0). uv and Poetry lock a package at several versions on purpose when they split it by
environment markers (uv's `resolution-markers` and the `marker` of the dependency entries naming a
version, Poetry's `markers`, else `python-versions`); those versions install apart, so they are not
reported. Without a dedupe command (yarn, uv, Poetry) the rule only reports. Go builds with one
version of each module, so only the highest version in `go.sum` counts as locked; NuGet, Gradle,
and sbt resolve one version per target framework or configuration, which split versions the same
way.

`lockfile/missing` and `lockfile/out-of-date` run the package manager's lockfile sync for a root
lockfile (`go mod tidy`, `uv lock --no-build`, `composer update --lock`); the others only report,
since Poetry, Bundler, pub, NuGet, Gradle, and sbt resolve by running or building the repository's
manifests.
| community | `community/*` (5 files) | usability | A | a license file |
| licenses | `licenses/not-allowed` | compatibility | R | `tolva-sbom` |
| licenses | `licenses/unknown` | compatibility | R, A | `tolva-sbom` |

`tolva repo:modules` prints the same list for a repository, with whether each module applies.
Repositories add their own rules through [plugins and pattern rules](design/interfaces/modules.md#plugins).
To support another language, CI service, forge, agent, reviewer, update bot, or report format, write
a plugin: the [plugin guide](guides/plugins.md) has an example for each.

## Measured values

Every rule above is an indicator ([quality](design/model/quality.md#indicator)). For most, the
value is the rule's signal count, lower is better, with the tolerance the aspect's weight gives
(critical 0, high 1, normal 3, low none). Counts against a limit count what exceeds it:
`complexity/complex-function` is the number of functions over `modules.complexity.maxCcn`, not a
complexity total, and `complexity/deep-nesting` the functions nested deeper than
`modules.complexity.maxNesting` (default 4). Two rules measure a judged value instead, in their own direction and unit:

| Indicator        | Value                                                                            | Direction |
| ---------------- | -------------------------------------------------------------------------------- | --------- |
| `coverage/lines` | Percent of lines covered, from the `tolva-coverage` lcov                         | up        |
| `types/escapes`  | Type escapes such as `any`, `@ts-ignore`, and `type: ignore` in non-test sources | down      |

Raw values are informational: recorded and charted with their trend, never judged, so they have no
tolerance, are never near or in breach, and never fail Verify. They are measured by
[tolva-metrics](design/structure/metrics-engine.md) over non-test, non-generated files of the
languages it supports, and have no value where it is not installed:

| Indicator                       | Value                                                          | Unit          | Direction |
| ------------------------------- | -------------------------------------------------------------- | ------------- | --------- |
| `complexity/cyclomatic-total`   | Cyclomatic complexity summed over every function               | cyclomatic    | down      |
| `complexity/cyclomatic-max`     | The highest cyclomatic complexity of one function              | cyclomatic    | down      |
| `complexity/cognitive-total`    | Cognitive complexity summed over every function                | cognitive     | down      |
| `complexity/nesting-max`        | The deepest nesting of conditionals and loops in one function  | depth         | down      |
| `complexity/params-max`         | The most parameters of one function                            | parameters    | down      |
| `docs/comment-density`          | Comment lines over comment and code lines, in percent          | %             | up        |
| `docs/doc-coverage`             | Exported functions with a doc comment or docstring, in percent | %             | up        |
| `duplicates/lines`              | Lines inside a block `duplicates/block` reports                | lines         | down      |
| `duplicates/ratio`              | Those lines over every line, in percent                        | %             | down      |
| `graph/cycles`                  | Import cycles: files that reach each other at run time         | cycles        | down      |
| `graph/max-fan-out`             | The most source files one source file imports                  | files         | down      |
| `graph/avg-instability`         | The mean instability (Ce / (Ca + Ce)) of directories           | ratio         | down      |
| `api/exported-count`            | Exported functions: the public API surface                     | functions     | down      |
| `classes/count`                 | Classes declared in source files                               | classes       | down      |
| `classes/wmc-max`               | The highest weighted methods per class (WMC)                   | cyclomatic    | down      |
| `classes/lcom4-max`             | The most method groups sharing no member in one class (LCOM4)  | groups        | down      |
| `classes/dit-max`               | The deepest inheritance (DIT) of one class                     | depth         | down      |
| `metrics/code-lines`            | Lines of code: lines a token other than a comment touches      | lines         | down      |
| `metrics/files`                 | Source files measured                                          | files         | down      |
| `metrics/function-length-p90`   | The 90th percentile of the lines of code of functions          | lines         | down      |
| `metrics/halstead-volume-total` | Halstead volume summed over every function                     | bits          | down      |
| `metrics/maintainability-avg`   | The mean maintainability index (0 to 100) of functions         | index         | up        |
| `metrics/churn-files`           | Files changed in the last 180 days of history                  | files         | down      |
| `metrics/hotspot-top-score`     | The score (0 to 100) of the hottest file, complexity × churn   | score         | down      |
| `tests/test-ratio`              | Lines of code of test files per line of code of other files    | ratio         | up        |
| `tests/assertion-density`       | Assertions in test files per 100 lines of their code           | per 100 lines | up        |
| `smells/empty-catch`            | Empty exception handlers, without even a comment               | handlers      | down      |
| `smells/catch-all`              | Handlers of every exception that neither rethrow nor log       | handlers      | down      |
| `smells/magic-numbers`          | Number literals in functions that nothing names                | numbers       | down      |
| `smells/long-conditions`        | Conditions of four or more operands joined by `&&` and `\|\|`  | conditions    | down      |
| `smells/large-switches`         | Switches and matches of ten or more arms                       | switches      | down      |
| `smells/deep-callbacks`         | Anonymous functions three deep within one another              | callbacks     | down      |
| `smells/flag-params`            | Positional boolean parameters, setters left out                | parameters    | down      |
| `smells/unused-private`         | Private functions whose name appears nowhere else in the file  | functions     | down      |
| `smells/god-files`              | Files over the function or export budget of `smells/god-file`  | files         | down      |
| `security/dynamic-eval`         | Calls running code or a shell command built at run time        | calls         | down      |
| `security/dynamic-import`       | Imports of a module named at run time                          | calls         | down      |
| `tests/no-assertion`            | Test cases that run without an assertion of their own          | tests         | down      |
| `tests/skipped`                 | Skipped and pending test cases                                 | tests         | down      |
| `tests/sleep`                   | Test cases that sleep or wait on a timer                       | tests         | down      |
| `tests/conditional`             | Test cases with `if`, `switch`, or `match` (Go left out)       | tests         | down      |

The `tests/` values read test files: the language-neutral test paths (`tests/`, `.test.`, `_spec.`,
...) and the ones each ecosystem adds (`*Test.java`, `Tests/` in Swift, ...), generated files left out.
An assertion is a test framework's assertion statement or call (`expect(...)`, `assert`, `assert_eq!`,
`t.Errorf`, `self.assertEqual`, ...), counted once per assertion; the engine's
[assertion tables](design/structure/metrics-engine.md#assertions) list the patterns per language.

The `smells/`, `security/`, and test case values count what the engine's
[smell tables](design/structure/metrics-engine.md#smells) find, per language, broken down by
function (or test case) for the trade-off. They favor precision: a smell is a pattern of one file's
syntax tree, with no types and no other files, so the rules miss rather than misreport. Code
inside test cases and Rust `#[cfg(test)]` modules is not product code. Test case values also read
Rust files, whose tests sit in the module they test, and skip `fixtures` and `testdata`
directories. Known limits: a test that asserts through a helper counts as having no assertion
(which is why `tests/no-assertion` is counted, never reported); untyped flags are found only by a
`true` or `false` default; Go has no handlers or private functions to read and Rust no `eval`; a
function reached only by reflection reads as unused. The budget rules (`smells/swallowed-exception`,
`smells/flag-arguments`, `smells/god-file`, `security/eval-call`, `tests/focused`,
`tests/long-test`) report one signal per function, file, or test case, fingerprinted by its path
and name, with budgets under `modules.smells` (`maxFlagParams` 2, `maxFunctions` 50, `maxExports`
30, `maxTestLength` 100).

Benchmarks are raw values too: `bench/result:<name>` is one indicator per benchmark of the
`tolva-bench` artifact, in its own unit and direction, recorded per default-branch commit and
charted. Their scale in the trade-off is 5% of the base value. Timings depend on the runner, so
they are judged only head against base measured beside it in one CI job: `bench/regression`
counts the benchmarks worse than their base by more than `modules.bench.threshold` percent (10) and
more than `modules.bench.noise` (2) standard deviations of the difference, and Verify raises each
new one as a `bench/regression` finding, which asks for a decision. `bench/slow` counts the head
benchmarks worse than their `modules.bench.targets` value. With `revise.bench` (a command printing a
`tolva-bench` file) on the base branch, `stage:improve` fixes either rule's benchmark with the `perf`
recipe: an agent climbs in rounds, each kept only when the benchmarks measured on one machine are
faster than the round before beyond the noise, and the tests and the differential checks must stay
the same.

Other raw values come from lockfiles and sources rather than the engine, with the same rules:

| Indicator         | Value                                                                                   | Unit     | Direction |
| ----------------- | --------------------------------------------------------------------------------------- | -------- | --------- |
| `deps/direct`     | Packages the manifests declare, by name, summed over the lockfiles that record them     | packages | down      |
| `deps/transitive` | Other locked packages, by name and version, without the repository's workspace packages | packages | down      |
| `deps/libyear`    | Years each locked direct dependency lags behind its latest release, summed (libyear)    | years    | down      |
| `types/coverage`  | Code lines of non-test TypeScript and Python sources without a type escape, in percent  | %        | up        |

- **Dependencies** read `pnpm-lock.yaml` and `package-lock.json` (their importers and root
  entries), `yarn.lock` (Berry: its workspace entries; v1: the root `package.json` and the
  workspaces it names), `Cargo.lock` (what its workspace members depend on), `uv.lock` (what its
  local members depend on, dev and optional groups included), and `poetry.lock` with the root
  `pyproject.toml` (the names `[project]`, `[dependency-groups]`, and `[tool.poetry.*dependencies]`
  declare). Other lockfiles do not say which packages are direct, so they count toward none of the
  three; without such a lockfile the values are missing.
- **libyear** is, for each direct package at its locked version, the time from that version's
  release to the release of the registry's latest stable version, never below 0, in years of
  365.25 days. The release dates come from the npm registry, crates.io, and PyPI (a version's
  earliest upload; `info.version` as the latest), over https, cached for a day under
  `$XDG_CACHE_HOME/tolva/releases` (`~/.cache/tolva/releases`). They are registry metadata, so
  tolva looks them up whatever `tools.fetch` says; the owner config turns them off with
  `tools.registryLookups: false` (offline or air-gapped machines) and bounds their total time per
  run with `tools.registryBudgetSeconds` (60 by default; after it, only cached entries answer).
  Offline it uses an older cache entry. The value is missing, not 0, with the reason on the
  `lockfile` module's skipped `package-ages` provider, when lookups are off or when any package has
  no answer at all. `repo:doctor` says whether lookups run. A package the registry does not know
  (a private one), or a version it does not date, adds nothing.
- **Type coverage** is `100 × (1 − escaping lines / code lines)` over the files `types/escapes`
  reads. Escaping lines are the lines that count toward `types/escapes`, each once, a line holding
  only `@ts-ignore` among them. Code lines are the lines that are neither blank nor only a comment,
  plus those directive lines. It measures escapes, not missing annotations: an unannotated Python
  file without `Any` or `type: ignore` counts as covered, and `@ts-nocheck` counts as one line.

The engine's [metrics](design/structure/metrics-engine.md#metrics) define nesting, Halstead volume,
the maintainability index, and what each language counts as exported and as documentation; its
[import graph](design/structure/metrics-engine.md#import-graph) defines how imports resolve per
ecosystem, which imports are type-only (no edge unless `modules.architecture.typeOnlyEdges` is
`include`), coupling, cycles, and the CK metrics of classes; its
[history](design/structure/metrics-engine.md#history) defines churn and hotspots, which also break
ties between Improve candidates and are listed by `repo:status`.

`quality:record` stores every indicator's value per default-branch commit in `indicators.jsonl` on
the `tolva/history` branch. The [indicator reference](https://tolva-dev.github.io/tolva/reference/indicators/)
([source](../site/src/content/docs/reference/indicators.md)) lists each indicator with its kind,
unit, direction, the artifacts and tools it needs, and its threshold option.

Verify also computes values per pull request that are judged on the change and not recorded as
indicators:

| Value                                                                       | Finding                                                                     | Limit                                                          |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Patch coverage                                                              | `coverage/patch-below`                                                      | `verify.patchCoverage`; without it the result is unknown       |
| Changed lines outside tests, documentation, generated files, and lockfiles  | `transition/over-budget`                                                    | `verify.budget.<origin>`: build 1000, improve 300, else none   |
| Assertions and skips                                                        | `transition/tests-reduced`                                                  | Any net removal or new skip                                    |
| Ignore entries                                                              | `transition/ignores-added`                                                  | Any added or widened entry                                     |
| Runtime results                                                             | `runtime/smoke-failed`, `runtime/behavior-changed`, `features/claim-broken` | Any failure or difference                                      |
| Breaking changes to the public API (`api/breaking-changes`)                 | `api/breaking-change`; `api/internal-change` and `api/added` inform         | Any removed, unexported, or incompatibly changed public export |
| Benchmarks against the base measured on the same runner (`tolva-bench`)     | `bench/regression`                                                          | `modules.bench.threshold` (10%) and `.noise` (2 σ)             |
| Entry points (CLI commands and flags, HTTP routes) and behavior tests added | `tradeoff/untested-capability` informs                                      | Entry points added without any behavior test                   |

Not measured yet: distributions such as complexity per function, and a pull request's net change
across indicators ([#355](https://github.com/tolva-dev/tolva/issues/355)).

## Status

What each part of tolva does today, with the open issue that tracks what is left. The roadmap and
the remaining smaller tasks are in [#125](https://github.com/tolva-dev/tolva/issues/125).

### Stages and work types

| Stage                                      | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Left                                                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| [Verify](design/stages/verify/README.md)   | Static, transition, feature, patch coverage, runtime, and model checks on every pull request; [methods](#verify-methods)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | [#89](https://github.com/tolva-dev/tolva/issues/89)                                                        |
| Review                                     | tolva's review with refutation and panels, dependency review for the registries in [Ecosystems](#ecosystems), and external reviewers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | [#91](https://github.com/tolva-dev/tolva/issues/91), [#235](https://github.com/tolva-dev/tolva/issues/235) |
| [Revise](design/stages/revise.md)          | Bot rebases, the base merged into tolva's own pull requests behind it (and `revise.refreshBehind`), pushed fixes and lockfiles, and the `repair-tests` (with the failing checks' CI job logs) and `resolve-conflicts` repairs; Learn's config change made again on a new base                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |                                                                                                            |
| [Land](design/stages/land.md)              | Land rules, the merge train, escalation, closing tolva's own changes Verify rejected, and settling tolva's own decisions by policy (`owned`); exit criteria wait for real repositories                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | [#125](https://github.com/tolva-dev/tolva/issues/125)                                                      |
| [Improve](design/stages/improve/README.md) | Deterministic fixes, the `improve-fix` recipe, and the `perf` recipe for benchmarks, WIP limit, module budgets, cool-down, `improve.ignore`, and the behavior guard                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | [#84](https://github.com/tolva-dev/tolva/issues/84), [#337](https://github.com/tolva-dev/tolva/issues/337) |
| Learn                                      | Ignore proposals for improvements closed unmerged (with Land's reason when it closed them) or declined by the fix agent, inserted into `.tolva/config.yml` without touching other lines; its pull requests have origin `learn`, tolva's own for Revise and the `owned` policy                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |                                                                                                            |
| [Build](design/stages/build/README.md)     | Idea triage, discussion rounds, spec approval, feature pull requests, planning, and implementation through the `implement`, `bugfix`, and `refactor` recipes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | [#95](https://github.com/tolva-dev/tolva/issues/95), [#297](https://github.com/tolva-dev/tolva/issues/297) |
| [Release](design/stages/release.md)        | First slice: the `release` loop and its thresholds, `stage:release` (version, linked notes, manifests for npm and Cargo, changelog, candidate), Verify against the last tag with the npm pack smoke and the API diff, breaking API changes making the release major, the `release` decision, and the tag and forge release                                                                                                                                                                                                                                                                                                                                                                                                                             | [#322](https://github.com/tolva-dev/tolva/issues/322)                                                      |
| [Daemon](design/structure/scheduler.md)    | Loops `record`, `review`, `revise`, `land`, `learn`, `improve`, `decisions`, `triage`, `build`, `promote`, and `release`; admission, daily and monthly model budgets, subscription utilization ceilings, forge quota (conditional reads, throttle retry, settled items left by idle sweeps), stuck work, drain, notifications, the managed temp root and disk budgets (`operate:prune`), `operate:status` (with the pull requests waiting for a person, by reason), `operate:usage`, `operate:serve` (a sidebar grouped by scope; repository, job analytics, and masked read-only config pages; pull requests, issues, commits, and files linked to the forge; a Waiting for you list on the Decisions page and the overview), and the container image |                                                                                                            |

The [work model](design/work/README.md) is built: [layered prompts](design/work/tasks.md#prompt-layers),
[classification](design/work/classification.md) with a work type per work, deterministic first
(Verify and Review classify [pull requests](design/work/classification.md#pull-requests); Improve
does not classify), [attempts](design/work/attempts.md) (retry, best-of-N, and panels), and
[configuration](design/work/configuration.md) of guidance, agents, attempts, budgets, and diff limits
per work type. The built-in work types are `feature-slice`, `signal-fix`, `bug-fix`, `refactor`,
`dependency-update`, and `release` ([recipes](design/work/recipes.md#built-in-recipes)).

[Packages](design/model/packages.md) below the root are opt-in (`packages` in `.tolva/config.yml`):
detected from pnpm, npm, and yarn workspaces, Cargo workspaces, `go.work`, Gradle settings, and Maven
modules, or declared by glob, with per-package module options and aspect weights. `quality:check`
reports each package, `quality:record` records each package's values, and `stage:verify` reports the
packages a change touches and their dependents. Package values come from signals in the package's
files and from metrics that can be measured over a subset of files (line coverage, type escapes,
and the size and complexity totals); the rest are under [Not yet](#not-yet).

### Verify methods

| Method                     | Status                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Static                     | CI checks, new signals, patch coverage, tests reduced, the diff budget, ignores added, and the exported API diff (JavaScript, TypeScript, Python, Go, Rust, Java, Ruby). Mutation testing, other contract checks (schema, migration, architecture), size budgets, and benchmarks are not built ([#125](https://github.com/tolva-dev/tolva/issues/125)) |
| Model                      | Code review, which also judges intent and test adequacy, with refutation and panels; dependency review; risk. The walkthrough (`describe-change`) is not built ([#125](https://github.com/tolva-dev/tolva/issues/125))                                                                                                                                 |
| Behavior verification      | First slice: [claim cases](design/stages/verify/runtime.md#claim-cases) declared on the base branch; the rest under [Not yet](#not-yet)                                                                                                                                                                                                                |
| Differential testing       | First slice: [differential checks](design/stages/verify/runtime.md#differential-testing) declared on the base branch; the rest under [Not yet](#not-yet)                                                                                                                                                                                               |
| Existing end-to-end suites | Through CI, as `ci/failed` findings                                                                                                                                                                                                                                                                                                                    |
| Visual comparison          | Not built ([#264](https://github.com/tolva-dev/tolva/issues/264))                                                                                                                                                                                                                                                                                      |
| Smoke run                  | First slice: [smoke checks](design/stages/verify/runtime.md#smoke-run) declared on the base branch                                                                                                                                                                                                                                                     |
| App setup, agent cases     | First slice: [suggested](design/stages/verify/runtime.md#suggested-setup), [investigated](design/stages/verify/runtime.md#investigated-setup), and [updated setup](design/stages/verify/runtime.md#updated-setup); [drafted cases](design/stages/verify/runtime.md#drafted-cases)                                                                      |
| Agent judgment of cases    | First slice: [judged cases](design/stages/verify/runtime.md#judged-cases), an expectation no exact text states                                                                                                                                                                                                                                         |
| Generated properties       | Not built ([#89](https://github.com/tolva-dev/tolva/issues/89))                                                                                                                                                                                                                                                                                        |
| Preview deploy             | Not built ([#89](https://github.com/tolva-dev/tolva/issues/89))                                                                                                                                                                                                                                                                                        |

Runtime methods are selected by origin, Improve rule, and semver jump: smoke checks run for
`dependency` changes and the `improve` changes of `unused` rules (read from the
`tolva/improve/<rule>` branch), differential checks for the `improve` changes of refactoring rules
(`complexity`, `duplicates`, `metrics`, `bench`) and dependency majors (the largest jump the dependency update
readers find in the diff, else the one the title names), and either for `human` and `build` only
when `verify.runtime.<method>.origins` lists them, which also runs them for every change of a listed
origin; claim cases run on every change
([selection by origin](design/stages/verify/runtime.md#selection-by-origin)). The static and model
columns of [selection](design/stages/verify/selection.md) are not selected per change.

### Not yet

- Packages ([#473](https://github.com/tolva-dev/tolva/issues/473)): package breaches in the verdict
  and package areas for verdict and land rules, work (Improve, review, `check --package`) targeting
  a package, independent package releases, owners and land rules per package, trade-off and run log
  events per package, `within` for the remaining metrics (duplication, architecture, type coverage,
  documentation), and the package level in the web UI.
- Release: publish dry-runs, ecosystem API compatibility tools (beyond the engine's API diff), vulnerability and license gates on the candidate,
  upgrade notes for breaking changes, the publish workflow from `repo:init`, refreshing an open
  candidate, workspace manifests, and the install-from-registry smoke and regression watch after a
  release ([#322](https://github.com/tolva-dev/tolva/issues/322)).
- Visual comparison of affected screens on base and head ([#264](https://github.com/tolva-dev/tolva/issues/264)).
- Generated properties and preview deploys as runtime methods ([#89](https://github.com/tolva-dev/tolva/issues/89)).
- A conformance signal for repositories without an app setup ([#89](https://github.com/tolva-dev/tolva/issues/89)).
- `stage:verify` drafting cases for a pull request on its own, cases for behavior no claim states,
  and recordings (screenshots) kept with the results ([#314](https://github.com/tolva-dev/tolva/issues/314)).
- Differential testing with recorded requests or inputs generated by a command on the base branch ([#389](https://github.com/tolva-dev/tolva/issues/389)).
- The walkthrough in the Verify report (`describe-change`) ([#125](https://github.com/tolva-dev/tolva/issues/125)).
- Reporting a conformance signal that Improve can fix by adding the tool or the CI job
  ([#125](https://github.com/tolva-dev/tolva/issues/125)).
- Diff size as a scheduler fact ([#125](https://github.com/tolva-dev/tolva/issues/125)).
- Performing the `suppress`, `decision`, and `followup` intents; they are recorded only ([#125](https://github.com/tolva-dev/tolva/issues/125)).
- Trust levels (L0–L2) as a policy setting, and trust level proposals from `operate:rates`; trust is
  set through land rules, verdict rules, and the intent policy ([#125](https://github.com/tolva-dev/tolva/issues/125)).
- `@tolva/ci` on npm, and the CircleCI, GitLab CI, and Bitbucket Pipelines templates running
  `npx @tolva/ci` (they run `@tolva/cli` until then); a `tolva-ci` bundle without the agent runners
  and notifiers the built-in plugin list brings ([#479](https://github.com/tolva-dev/tolva/issues/479)).
- Copilot code review and Greptile confirmed on real pull requests ([#91](https://github.com/tolva-dev/tolva/issues/91)).

## CI artifacts

The [CI contract](design/interfaces/ci-contract.md) defines `tolva-coverage` (lcov), `tolva-tests`
(JUnit), `tolva-findings` (SARIF), `tolva-sbom`, and `tolva-bench` (benchmarks). Language support follows three principles:

1. **Language-neutral first.** Modules over workflows, manifests, containers, documentation,
   runtimes, and standard reports (SARIF, lcov, JUnit, CycloneDX) work for every language at once.
2. **Polyglot tools before per-language tools.** One provider over OSV-Scanner, Semgrep, gitleaks,
   lizard, or jscpd covers every ecosystem those tools support.
3. **Ecosystems by reach.** Built-in per-language rules go to the most widely used open-source
   ecosystems; everything else is a plugin, built on the same contract.

| Group | Ecosystems                                     | Built in                                                                      |
| ----- | ---------------------------------------------- | ----------------------------------------------------------------------------- |
| A     | JavaScript/TypeScript, Python, Java/Kotlin, Go | Per-language rules, runtime support data, and `init` CI steps                 |
| B     | Rust, C#/.NET, PHP, Ruby                       | Runtime support data and `init` CI steps; rules where cheap                   |
| C     | C/C++, Swift, Dart, Elixir, Scala, others      | Detection; `init` CI steps for Swift, Dart, and Elixir; rules come as plugins |

Per-language rules sit behind providers, so adding an ecosystem to a rule (`unused/dependency` for
Go, say) is a provider, not a new rule, and can ship in a plugin before it moves into the built-in
set. Each ecosystem has a known way to produce the artifacts:

| Ecosystem             | lcov or Cobertura                            | JUnit                         | SARIF                              |
| --------------------- | -------------------------------------------- | ----------------------------- | ---------------------------------- |
| JavaScript/TypeScript | vitest/jest coverage with lcov               | vitest/jest junit reporter    | ESLint SARIF formatter, CodeQL     |
| Python                | coverage.py `lcov`                           | pytest `--junitxml`           | ruff, Bandit, CodeQL               |
| Java/Kotlin           | JaCoCo or Kover XML → lcov (ReportGenerator) | Gradle test results, Surefire | SpotBugs, detekt, CodeQL           |
| Go                    | `go test -coverprofile` → gcov2lcov          | gotestsum `--junitfile`       | golangci-lint SARIF, gosec, CodeQL |
| Rust                  | cargo-llvm-cov `--lcov`                      | cargo-nextest junit           | clippy-sarif                       |
| C#/.NET               | coverlet Cobertura                           | JunitXml.TestLogger           | Roslyn analyzers SARIF, CodeQL     |
| PHP                   | PHPUnit `--coverage-cobertura`               | PHPUnit `--log-junit`         | PHPStan or Psalm SARIF             |
| Ruby                  | simplecov-cobertura or simplecov-lcov        | rspec_junit_formatter         | RuboCop SARIF formatter, Brakeman  |
| Swift                 | `swift test` llvm-cov lcov                   | `swift test` xUnit            |                                    |
| Dart/Flutter          | `dart test`/`flutter test` lcov              | junitreport                   |                                    |
| Elixir                | ExCoveralls lcov                             | junit_formatter               |                                    |

The SBOM comes from one language-neutral step (syft through anchore/sbom-action, CycloneDX), except
where syft reads no licenses: pnpm (`pnpm licenses list --json`), Cargo (`cargo metadata`), Python
(`pip inspect`), Go (the license files of the modules `go mod download` fetched), and Bundler (the
specifications in the cached `.gem` archives) write a listing the gate action converts to CycloneDX
(`licenses` input); the measure action keeps it as `tolva-sbom` as it is (`sbom` input), since the
report formats read every listing.

`tolva init` writes the coverage and test steps into the measure job of the workflow for the
ecosystems it detects. It writes only the reports the project's own build can produce (a JaCoCo plugin, a PHPUnit
source filter, a gem); for a missing one the workflow carries a comment saying what to add. SARIF
steps are the repository's to add.

On CircleCI, `init` writes `.circleci/tolva.yml` beside the repository's own config: an orb-free
`test` job runs the same commands in a CircleCI image of the recipe's runtime (JavaScript, Go, and
Python; Node, Go, and Python images pinned by digest) and stores the reports under the artifact
names, then `measure`, `verify`, and `record` run tolva from npm. Other ecosystems get the measure,
verify, and record jobs and store their reports with the `store_artifacts` steps of the
[CI contract](design/interfaces/ci-contract.md#where-tolva-reads-them).

On GitLab CI, `init` writes `.gitlab/ci/tolva.yml` for `.gitlab-ci.yml` to include: a `tolva-test`
job runs the recipe's commands in a Docker official image of its runtime (Node, Go, and Python,
pinned by digest; the Go image gets `jq`), keeps the reports under the artifact names, and hands them
to `tolva-measure` through `needs`; `tolva-verify` runs in merge request pipelines and
`tolva-record` on the default branch in a `tolva-history` resource group, all with the forge token
from the `GITLAB_TOKEN` CI/CD variable and `@tolva/cli` pinned to the version npm lists as latest
when init ran; the record job pushes `tolva/history` with `-o ci.skip`, so it starts no pipeline.

On Bitbucket Pipelines, `init` writes `.bitbucket/tolva-pipelines.yml`, whose step definitions and
pipelines go into `bitbucket-pipelines.yml`, since Pipelines reads no other file: a `tolva-test`
step runs the recipe's commands in the same Docker official images and keeps the reports under the
artifact names as step artifacts, without failing the pipeline when the tests fail
(`on-fail: ignore`), so `tolva-measure` still measures the commit; it uploads the reports and its
bundle to the repository's Downloads as `tolva-<commit>.zip`, where tolva reads them back.
`tolva-verify` runs in pull request pipelines and `tolva-record` on the default branch in a
`tolva-history` concurrency group, all with the forge token from the `BITBUCKET_TOKEN` repository
variable.
