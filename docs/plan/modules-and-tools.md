# Modules, languages, and external tools

How the [module catalog](../design/stages/improve/catalog.md) gets filled, which languages come
first, and how tolva uses tools it does not ship.

## Languages

tolva is open source, so language support follows the open-source ecosystem rather than any one
user's repositories. Three principles decide the order:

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
set.

## Ways to get a signal

| Route        | How                                                                  | Needs                                     | Good for                                    |
| ------------ | -------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------- |
| In-process   | The module reads files with its own parser                           | Nothing                                   | Config, manifests, workflows, simple scans  |
| CI artifacts | The repository's CI runs the tool and uploads the contract artifacts | The CI contract (`tolva init` sets it up) | Coverage, tests, linters, security scanners |
| Local tool   | tolva runs a pinned tool in a worktree of the commit                 | The tool on the machine, `requires.tools` | Whole-repo analysis CI does not run         |

Prefer the first route, then the second. CI artifacts keep the gate and local checks on the same
evidence and put the tool's version under the repository's control. A local tool is the fallback
when nothing in CI produces the evidence. Any route can live in a [plugin](../design/interfaces/modules.md#plugins),
and a repository can add its own pattern rules without one.

### CI artifacts

The contract already defines `tolva-coverage` (lcov), `tolva-tests` (JUnit), `tolva-findings`
(SARIF), and `tolva-sbom`. Each built-in ecosystem needs a known way to produce them:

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

The SBOM comes from one language-neutral step (syft through anchore/sbom-action, CycloneDX), except
where syft reads no licenses: pnpm (`pnpm licenses list --json`), Cargo (`cargo metadata`), Python
(`pip inspect`), Go (the license files of the modules `go mod download` fetched), and Bundler (the
specifications in the cached `.gem` archives) write a listing the gate action converts to CycloneDX (`licenses` input).

`tolva init` writes these steps into the gate workflow for the ecosystems it detects. A recipe
writes only the reports the project's own build can produce (a JaCoCo plugin, a PHPUnit source
filter, a gem); for a missing one the workflow carries a comment saying what to add.

### Local tools

A module declares `requires.tools` (name, exact version, arguments, launcher). tolva runs the tool
in a checkout of the commit's tree with a timeout and the agent environment, caches the output by
tool, version, and tree hash under the XDG cache directory, and skips the module with a reason when
the tool is missing; `repo:doctor` lists what is missing
([local tools](../design/interfaces/modules.md#local-tools)).

Decided by the owner: a tool is used when it is already installed at the pinned version (a binary
on the PATH whose `--version` matches). Fetching on demand (`npx -y pkg@x.y.z`, `uvx tool==x.y.z`)
is opt-in through the owner config, `tools.fetch: true`, and off by default; in CI
(`stage:verify --ci`) it needs `tools.fetchInCi: true` instead. Nothing ever runs from
the repository under review: PATH entries inside it are ignored and launchers start outside it, so
a pull request cannot change what tolva executes.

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
- [x] lockfile: duplicate versions of a package within one major (pnpm, npm, yarn v1; fixed by
      the package manager's dedupe since Phase D, yarn report only)
- [x] tests: slow tests from the `tolva-tests` JUnit artifact
- [x] runtime: Go, Java, PHP, and .NET support data and pins; runtimes are data (`RuntimeSpec`), so a
      plugin adds one as `ecosystems: [{ id, runtimes: [...] }]`
- [x] secrets: committed credentials by well-known token formats and private key headers
- [x] community: SECURITY.md, CONTRIBUTING, code of conduct, issue and pull request templates
- [x] actions: expression injection into `run:` and jobs without `timeout-minutes`

### Phase B: CI artifacts

- [x] sarif: every result in `tolva-findings` as a signal, grouped per tool and rule, with the
      tool's severity; covers CodeQL, ESLint, RuboCop, clippy, detekt, ruff, hadolint, Semgrep
- [x] licenses: dependency licenses from `tolva-sbom` against an allow list (permissive by default,
      `modules.licenses.allow`); an SBOM that knows the license of fewer than half its
      packages is reported once and points to `repo:init`; pnpm, Cargo, and Python projects list
      licenses (`pnpm licenses list --json`, `cargo metadata`, `pip inspect`, Go module license
      files, cached gem metadata), which the gate
      action converts to CycloneDX
- [x] tests: flaky tests from JUnit history on `tolva/history` (failed tests recorded per default-branch
      run) and from runner retry markers
- [x] `init` writes the artifact steps per built-in ecosystem: JavaScript/TypeScript (vitest), Python
      (pytest), Go, Rust (nextest, cargo-llvm-cov), .NET (coverlet, JUnit logger), Java/Kotlin
      (Gradle or Maven, JaCoCo or Kover), PHP (PHPUnit), and Ruby (RSpec, simplecov) (#69)

### Phase C: local tools

- [x] Tool runner: `requires.tools`, pinned versions, cache by tree hash, timeouts, `doctor`;
      used by every measuring command; in `stage:verify --ci` only from the PATH unless the owner
      sets `tools.fetchInCi`
- [ ] A missing tool as a conformance signal (open: a missing local tool depends on the machine,
      not the repository, so today it is a skipped module and a `repo:doctor` warning)
- [x] vulnerabilities: OSV-Scanner 2.7.1 (binary only; OSV ships no npm or PyPI package) over
      every lockfile (npm, pnpm, yarn, Bundler, Cargo, Go, Gradle/Maven, PyPI, Composer, NuGet):
      `vulnerabilities/vulnerable-dependency`, one signal per package and advisory with the CVSS or
      database severity, keyed by lockfile, package, and advisory id. A fixed version within the
      caret range of the locked one runs the ecosystem's lockfile-only `update` (pnpm, npm, Cargo,
      Go, uv, Composer);
      a fix outside it, or a lockfile without an update command, goes to an agent; no fixed
      version is report only
- [x] unused code: knip (TypeScript/JavaScript): `unused/file`, `unused/export` (agent),
      `unused/dependency`, `unused/dev-dependency` (a manifest edit, then the lockfile synced by
      `pnpm install --lockfile-only` or `npm install --package-lock-only`)
- [x] unused code without running repository code: knip with a tolva config written outside the
      checkout (`ToolRequirement.files`, `{input}`) that turns each of its 223 plugins off, replaces
      the repository's knip config, and overrides `preprocessor` and `workspaces` of package.json
      `knip`. Entries are knip's defaults, package.json `main`/`module`/`bin`/`exports` and the files
      its scripts name (knip reads those itself), and by convention tool configs (`*.config.*`,
      `.*rc.*`), tests, stories, and `scripts/`, which knip parses without running. Verified on a
      fixture whose `vitest.config.mjs`, `knip.config.js`, and package.json `knip.preprocessor`
      write files when run: nothing ran, and the unused file, export, type, dependency, and
      devDependency were still found (on tolva itself the results equal the full mode's minus three
      false positives under `scripts/`). knip still loads the files under `include` of
      pnpm-workspace.yaml as code, so such a workspace is refused. Default on;
      `modules.unused.runRepositoryConfigs: true` runs knip with the repository's configuration and
      plugins (it loads the knip config and the tools' config files: a `vitest.config.mjs` runs),
      which finds dependencies used only from configs it cannot parse, such as eslint plugins named
      by string
- [x] unused Rust dependencies: cargo-machete 0.10.1 (`binary`; reads sources, runs nothing, so
      no opt-in: requirements and opt-ins are per provider): `unused/dependency` on the Cargo.toml
      line, fixed by removing the entry and `cargo update --workspace`; cargo-udeps needs a nightly
      toolchain and builds the crate, running its build scripts, so it is not planned
- [x] duplicates: jscpd (language-neutral): `duplicates/block` per duplicated block pair above
      `modules.duplicates.minTokens` (default 50) and `minLines` (default 5); jscpd scans at 25
      tokens and 3 lines, the lowest the options go; clones in data formats (JSON, YAML), documentation,
      generated files, or only between tests are left out
- [x] complexity: lizard (language-neutral cyclomatic complexity and function length):
      `complexity/complex-function` and `complexity/long-function`
- [x] secrets: gitleaks 8.30.1 (`binary`; `dir` over the checkout, secrets redacted to 15% before
      the report is written and cached): `secrets/gitleaks` for what the built-in token formats miss,
      leaving out a line `secrets/committed` already reported; report only
- [x] container: hadolint 2.15.1 (`binary`) over every Dockerfile, with the repository's
      `.hadolint.yaml`: `container/hadolint` at hadolint's level, without DL3002, DL3006, and DL3007,
      which the built-in rules report; agent fix (hadolint has no autofix)
- [x] workflows: actionlint 1.7.12 (`binary`, its shellcheck and pyflakes integrations off so the
      output does not depend on the machine) and zizmor 1.33.1 (`uvx`, `--offline`):
      `workflows/actionlint` and `workflows/zizmor`, without what `actions/*` reports (unpinned
      actions, expression injection); agent fix (zizmor's fixes are mostly marked unsafe)
- [x] shell: shellcheck 0.11.0 (`binary`; the `shellcheck-py` wheel has its own version numbers)
      over `.sh` and `.bash` scripts: `shell/shellcheck`, fixed with shellcheck's own replacements
      when they stay on the finding's line and the line has no tabs, else by an agent
- [x] Ignore files (`Module.ignoreFiles`): `stage:verify` flags ignores a change adds or widens in
      `osv-scanner.toml`, `.gitleaksignore`, `.gitleaks.toml`, `.hadolint.yaml`, actionlint and
      zizmor configs, `.shellcheckrc`, and knip's config (only with `runRepositoryConfigs: true`,
      since the safe mode ignores it) as `transition/ignores-added` (`decide`) (#245)
- [ ] Inline suppressions (`# shellcheck disable=`, `# zizmor: ignore[...]`, `gitleaks:allow`) as
      ignores added
- [x] Pins kept current: `releases` on each requirement, `scripts/tool-pins.ts` and the weekly
      `Tool pins` workflow that opens an issue for newer releases, and a test that every built-in
      requirement is an exact pin (#244)
- [ ] shellcheck over workflow `run:` blocks (through actionlint's integration, which needs
      shellcheck resolved by the tool runner rather than whatever is on the PATH)
- [ ] gitleaks over the git history (`gitleaks git`), which needs the history in the checkout
- [x] Semgrep 1.187.0 (`uvx`) with the repository's own rule files only (`.semgrep.yml`,
      `.semgrep/**/*.{yml,yaml}`; registry rules need the network), `--metrics=off`, no version
      check, `--oss-only`: `patterns/security` (rules in the `security` category) and
      `patterns/findings`, keyed by rule id (Semgrep's path prefix on local rule ids, which names the
      runner's scratch directory, is dropped) and line text, fixed with the rule's `fix` as
      Semgrep's autofix writes it. Rules are patterns, so nothing from the repository runs; the
      rule files are a `semgrep` language fact so the module applies only where they exist;
      `.semgrepignore` entries a change adds are flagged
- [x] ruff 0.17.6 (`uvx`) and golangci-lint 2.15.0 (`binary`) as fallbacks when CI publishes no
      SARIF of them (`reportedInCi`): `lint/ruff` and `lint/golangci-lint`, fixed with ruff's safe
      fixes and a linter's single suggested fix (byte edits relocated by their lines, so several
      fixes to one file apply in one run). ruff reads the repository's configuration, TOML with no
      plugins, so no opt-in; `--no-respect-gitignore` keeps the machine's global gitignore out.
      golangci-lint runs `--no-config` (a repository config can load Go plugins, shared objects)
      with its default linters, and starts in the checkout (`ToolRequirement.cwd: 'root'`, binary
      tools only) so `go list` finds the module; loading packages runs no repository code;
      `GOTOOLCHAIN=local` (`ToolRequirement.env`) keeps go.mod from picking a toolchain, and
      `GOPROXY=off` (`offlineEnv`, unless `tools.fetch`) from downloading modules. A type-check failure fails the
      provider rather than reporting a clean run
- [ ] golangci-lint with the repository's configuration once custom linters (Go plugins) can be
      refused, and ruff `per-file-ignores` written as an inline table read as ignores

### Phase D: language-specific fixes

- [x] Deterministic fixes that run the ecosystem's own command in the worktree (`Ecosystem.commands`):
      `pnpm dedupe`, `npm dedupe`, and `cargo update --precise` for `lockfile/duplicate-versions`
      (yarn stays report-only: v1 has no dedupe, Berry runs the committed `yarnPath`); `manifest/missing-license` keeps its file edit, which needs no
      tool, and Bundler has no rule a conservative update would fix yet
- [x] Group C ecosystems as built-in plugins: Swift (SwiftPM, `Package.resolved` parser, SwiftLint,
      `swift test` with xUnit and llvm-cov lcov), Dart/Flutter (pub, `analysis_options.yaml`,
      `dart test`/`flutter test` with junitreport and lcov), Elixir (Mix, `mix.lock` parser, Credo,
      ExUnit with junit_formatter and ExCoveralls); Scala (`build.sbt`) and C/C++ (`CMakeLists.txt`,
      `meson.build`) detected only
- [ ] Per-language rules for group B where cheap; group C rules through plugins
