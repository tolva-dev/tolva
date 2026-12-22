# Modules

A module is the unit of extension. It packages the deterministic knowledge about one concern, such
as licenses, unused code, or code metrics, as a set of rules. tolva's core knows nothing about any
concern; everything Improve detects and much of what Verify checks comes from modules.

## Module, provider, rule, signal

```
module    license          one concern, one package, its own config
  provider  sbom           runs a tool or reads a CI artifact, once per commit
  rule      license/incompatible-dependency   pure function over provider output
  rule      license/missing-file
    signal  { rule, target: "pkg:npm/foo@1.2.0", value: { license: "GPL-3.0" }, fingerprint }
```

Providers do the I/O; rules only interpret. One tool run serves every rule that needs it, results
are cached per commit, and rules are tested with fixture data alone.

## Contract

```ts
interface Module {
  id: string; // "license"
  configSchema: Schema; // validated section in .tolva/config.yml
  requires?: {
    artifacts?: string[];
    tools?: ToolRequirement[];
    optIn?: string;
    registries?: boolean;
  }; // skipped when one is missing
  appliesTo(facts: RepoFacts): boolean; // e.g. only repositories with a manifest
  providers: Provider<unknown>[];
  rules: Rule[];
  ignoreFiles?: IgnoreFile[]; // files its tools read ignores from, for Verify (below)
}

interface Provider<T> {
  id: string; // "sbom", "lizard", "coverage", "sarif"
  appliesTo?(facts: RepoFacts): boolean; // one provider per ecosystem (below)
  requires?: ModuleRequirements; // what this provider alone needs (below)
  fallbackFor?: string; // runs only when that provider of the module cannot (below)
  run(ctx: ProviderContext): Promise<T>; // once per check; a throw skips the modules using it
}

interface ProviderContext {
  fs: FileSystem; // the commit being checked
  facts: RepoFacts;
  ecosystems: readonly Ecosystem[];
  bots: readonly UpdateBot[];
  artifacts: ArtifactSource; // CI contract artifacts
  reports: ReportSource; // the artifacts parsed by the report formats
  tools: ToolSource; // local tools from requires.tools, run at this commit
  records: readonly HistoryEntry[];
  config: unknown; // the config section of the module the provider runs for
}

interface Rule {
  id: string; // "license/incompatible-dependency"
  severity: 'low' | 'medium' | 'high';
  uses: string[]; // provider ids
  detect(input: RuleInput): Signal[]; // pure: provider output, facts, config
  metric?: Metric; // a measured value as the indicator instead of the signal count
  thresholds?: { key: string; default: number }[]; // module options whose limits decide what it counts
  fix?(signal: Signal, ctx: FixContext): Promise<FixStep[]>; // deterministic fix
  brief?: string; // narrow instructions for an agent, for signals marked fixable: agent
  agentFix?: AgentFixPolicy; // how Improve groups and checks an agent's fix (below)
  verify?(ctx: Context, signal: Signal): Promise<Verdict>; // defaults to re-running detect
  group?: (signal: Signal) => string; // signals with one key share a PR
}
```

`ProviderContext.fs` is the repository at the commit being checked: `read` and `glob`, and, where
version control is available, a read-only `blame(path)` giving when each line last changed (no
authors). The cli implements it with `git blame --porcelain`, for the working tree and for committed
trees, caching committed blames by tree hash; `notes/aging` dates comments with it.

`fixable` on each signal follows from the rule: `deterministic` when `fix` covers it, `agent` when
only `brief` does, `none` when it is report-only.

### Fixes

```ts
type FixStep = FileEdit | FixCommand;
interface FileEdit {
  path: string;
  content: string;
}
interface FixCommand {
  command: string;
  args: string[];
} // run at the root, no shell

interface FixContext {
  fs: FileSystem; // the repository, with earlier fixes of the same run applied
  facts: RepoFacts;
  bots?: readonly UpdateBot[];
  ecosystems?: readonly Ecosystem[]; // for commands the ecosystems declare
  resolveRef?(slug: string, ref: string): Promise<string | undefined>; // a tag of a repository on the forge → its commit
}
```

A fix returns the files to write, the commands to run, or nothing when it cannot fix the signal.
Edits compose on an overlay; once they are written, each distinct command runs once, in order, in
the fix worktree, with a timeout and the agent environment (no forge credentials). Commands come
from the ecosystem plugins (`Ecosystem.commands`), never from the repository's own scripts, and
skip lifecycle scripts and hooks; a command whose tool is not installed is skipped with the reason.
Whether it worked is decided as for any fix: re-running the rule. `lockfile/duplicate-versions`
runs the package manager's dedupe this way, `lockfile/missing` and `lockfile/out-of-date` its
lockfile sync, and `vulnerabilities/vulnerable-dependency` its lockfile-only update to a fixed
version.

## One rule, two uses

| Used by | Question                                                           | Scope                                                          |
| ------- | ------------------------------------------------------------------ | -------------------------------------------------------------- |
| Verify  | Did this change introduce a new violation, or breach an indicator? | Signals on changed lines or added packages, compared with base |
| Improve | Which existing violations should be fixed next?                    | All signals in the repository                                  |

A module written once both blocks regressions and burns down existing debt.

## Measurements

Every rule is an [indicator](../model/quality.md): its signal count, or with `metric` a measured
value such as line coverage (`coverage/lines`) or type escapes (`types/escapes`), judged in the
metric's `direction` and `unit`. A metric marked `informational` is a raw value, such as lines of
code or total cyclomatic complexity: recorded and charted with its trend, but without a tolerance,
so it is never near or in breach and Verify never fails a change for moving it. Such a rule usually
detects no signals; its indicator is only present where its provider ran. A raw value that grows
with the code base itself, such as lines of code, a complexity total, or a smell count, is marked
`kind: 'size'`: the trade-off of work that adds capability scores it against the change's growth,
not by its delta ([trade-off](../stages/verify/tradeoff.md#size-like-indicators)). A metric may also give
`parts`, its value broken down by a key stable across revisions, such as each function's complexity
keyed `path#name`: Verify shows the parts that changed most in the
[trade-off](../stages/verify/tradeoff.md#deltas), never judging them. A metric may give `within`,
its value over the files a predicate accepts, so a [package](../model/packages.md) gets its own value
(coverage of its files, its size and complexity totals); without it the metric is measured for the
whole repository only. A metric may instead give a
`series`, one indicator per item it reads, such as one per benchmark of the `tolva-bench` artifact
(`bench/result:<name>`): each is `<rule id>:<key>` with its own unit and direction, in the rule's
aspect, and the rule's own value is not reported. A rule that counts
what exceeds a limit, such as functions over a complexity budget, names the module options that set
it in `thresholds`; the [indicator reference](../../../site/src/content/docs/reference/indicators.md)
lists them. The indicator's high-water mark, drawdown tolerance, and
trend are handled by tolva, not by the module, so a repository with years of debt can adopt a module
on day one without a wall of failures. Each module declares which quality aspect its indicators
belong to.

## Languages

tolva is written in TypeScript but checks repositories in any language. Two things make that work:

- **Standard formats.** Providers read JUnit, lcov or Cobertura, SARIF, and CycloneDX, which every
  ecosystem's tools can produce ([CI contract](ci-contract.md)).
- **Providers per ecosystem behind one rule.** A rule such as `unused/dependency` consumes a
  normalized result, and providers for each ecosystem produce it: knip for Node, cargo-machete for
  Rust, debride for Ruby, detekt for Kotlin.

Polyglot tools (syft, osv-scanner, Semgrep, lizard, jscpd, gitleaks, actionlint) come first, since
one provider then covers every repository. tolva does not bundle tools: they run in CI and arrive
as contract artifacts, or run on the owner's machine as [local tools](#local-tools) at a pinned
version. The exception is parsing and counting: the [metrics engine](../structure/metrics-engine.md)
replaces lizard and jscpd behind the same rules.

## Ways to get a signal

| Route        | How                                                                  | Needs                                     | Good for                                    |
| ------------ | -------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------- |
| In-process   | The module reads files with its own parser                           | Nothing                                   | Config, manifests, workflows, simple scans  |
| CI artifacts | The repository's CI runs the tool and uploads the contract artifacts | The CI contract (`tolva init` sets it up) | Coverage, tests, linters, security scanners |
| Local tool   | tolva runs a pinned tool in a worktree of the commit                 | The tool on the machine, `requires.tools` | Whole-repo analysis CI does not run         |

Prefer the first route, then the second. CI artifacts keep the gate and local checks on the same
evidence and put the tool's version under the repository's control; which steps produce them per
ecosystem is in [support](../../support.md#ci-artifacts). A local tool is the fallback when nothing
in CI produces the evidence. Any route can live in a [plugin](#plugins), and a repository can add
its own pattern rules without one ([repository rules](#repository-rules)).

## Requirements

A module declares what it needs: CI artifacts (`requires.artifacts`) and local tools
(`requires.tools`). When one is missing the module is skipped with the reason, which `check` lists
under its skipped modules and `repo:doctor` reports with the fix. A module whose tool runs code from
the repository, such as a linter that loads the repository's JavaScript config, names a key of its config
section in `requires.optIn`; it is skipped (`opt-in: set modules.<id>.<key>: true`) and `repo:doctor`
leaves its tools out until the repository sets that key to `true`, the same trust it grants by
listing a plugin file of its own. Reporting a conformance signal
that Improve can fix by adding the tool or the CI job is still open.

A module with one provider per ecosystem puts the per-ecosystem part on the provider: an optional
`appliesTo(facts)` and its own `requires` (tools, artifacts, `optIn` naming a key of the module's
config section). A provider that does not apply is left out silently; one whose requirements are
unmet does not run, the module runs its other providers and the rules that read one of them, and
the check lists it under the module (`skippedProviders`). The module is skipped only when none of
its applicable providers can run. Rules that read several such providers use `outputIfRan`, and
`repo:ledger` leaves the issues of rules reading a skipped provider alone. `unused` is the example:
knip (JavaScript) and cargo-machete (Rust) both feed `unused/dependency`, each from its ecosystem
plugin as a module rule with `feeds` ([ecosystem](providers.md#ecosystem)), so the check plugin
names no tool. `lint` is the same with one rule per tool: the `python` and `go` plugins add ruff and
golangci-lint with their rules (`lint/ruff`, `lint/golangci-lint`, built by the generic
`lintRules`), and the module applies where one of the added providers does.

A provider that stands in for another names it in `fallbackFor`: it runs only when that provider
cannot run here, and is neither run nor listed while it can. `complexity` is the example: lizard is
the fallback for tolva's own engine (`tolva-metrics`), so a machine with the engine never runs or
fetches lizard, and one without it measures with lizard under the same rules and fingerprints. The
check then lists the engine under `skippedProviders`, `repo:ledger` still treats the rules lizard
measured as measured, and the module is skipped only when neither runs.

A provider whose tool can run in a mode that runs nothing from the repository uses that mode by
default and reads its opt-in from `ProviderContext.config` instead of `requires.optIn`. knip is the
example: by default it runs with a config tolva writes outside the checkout (`files`, `{input}`) that
turns every knip plugin off, so no config file of the repository is loaded; tool configs, tests,
stories, and `scripts/` are entries by convention, which knip parses without running, and
package.json `main`, `module`, `bin`, `exports`, and the files its scripts name are entries as knip
reads them. knip still loads the files under `include` of pnpm-workspace.yaml as code, so the
provider refuses such a workspace. `modules.unused.runRepositoryConfigs: true` runs knip with the
repository's own configuration and plugins instead.

### Provider failures

A provider that throws (a tool that crashes, times out, or writes no report) does not fail the
check. The check runs each provider once and records the error: the failed provider is listed
under every module that ran it (`skippedProviders`, reason `failed: <error>`), the module's other
providers and the rules that read only them still run, and the rules that read the failed provider
are skipped. When gitleaks crashes, `secrets/committed` still reports and `secrets/gitleaks` is
skipped. The module itself is skipped only when every provider it ran threw, with each error in
its reason (`gitleaks failed: …`). Since a failed provider is a skipped provider, `repo:ledger`
leaves the issues of the rules that read it open.

### Local tools

A module declares `requires.tools` (name, exact version, arguments, launcher). tolva runs the tool
in a checkout of the commit's tree with a timeout and the agent environment, caches the output by
tool, version, and tree hash, and skips the module with a reason when the tool is missing;
`repo:doctor` lists what is missing. A tool is used when it is already installed at the pinned
version; fetching it on demand is opt-in through the owner config (`tools.fetch`, and
`tools.fetchInCi` under `stage:verify --ci`). Nothing ever runs from the repository under review,
so a pull request cannot change what tolva executes. The contract and the rules:

```ts
interface ToolRequirement {
  name: string; // the executable: "lizard"
  version: string; // an exact pin: "1.26.1"
  launcher: 'binary' | 'npx' | 'uvx'; // how a missing tool is fetched, when allowed
  package?: string; // the npm or PyPI package, when it differs from name
  releases?: { registry: string; name: string }; // a plugin's release registry id; required for binary
  builtFrom?: string; // tolva's own engine: the crate it is built from, whose version the pin follows
  prebuilt?: { platforms: Record<string, string>; wasm?: string }; // npm packages of a binary tool's builds, by
  // platform key (linux-x64-gnu, darwin-arm64, win32-x64) and a wasm32-wasip1 one, found next to tolva
  run: string[]; // arguments; {root} is the checkout, {output} a directory for written files, {input} holds files,
  // {repository} and {revision} the repository and commit for a tool that reads history (no checkout, cached by commit)
  files?: Record<string, string>; // files tolva writes to {input} before the run: a generated config
  cwd?: 'root'; // start in the checkout instead of {output}; binary tools only
  env?: Record<string, string>; // set on every run: GOTOOLCHAIN=local
  offlineEnv?: Record<string, string>; // set unless the owner allows fetching: GOPROXY=off
  feature?: string; // what this invocation gives, when invocations of one tool resolve apart: "hotspots (history)"
  versionArgs?: string[]; // default ["--version"]
  timeoutMs?: number; // default 10 minutes
  cacheTtlMs?: number; // how long a cached run stays valid; default forever
}

interface ToolSource {
  missing(tool: ToolRequirement): Promise<string | undefined>; // why it cannot run here
  run(tool: ToolRequirement): Promise<ToolOutput>; // { exitCode, stdout, stderr when non-zero, files }
  releases?(source: ReleaseHistorySource, name: string): Promise<PackageReleases | undefined>;
  releasesOff?: string; // why `releases` is absent: the owner turned registry lookups off
}
```

`releases` dates a registry package (`{ latest?, dates }`) for `deps/libyear`, through a cache of a
day under `$XDG_CACHE_HOME/tolva/releases` shared by every tree a command measures. It is metadata,
looked up whatever `tools.fetch` says; offline it answers from an older entry, and without one it
answers undefined, never throws. A package the registry does not know has no dates. The owner
config turns it off (`tools.registryLookups: false`), and `releases` is then absent with
`releasesOff` saying why; `tools.registryBudgetSeconds` (60 by default) bounds the registries'
total time from the first request of the run, after which only cache entries answer. A provider
that declares `requires.registries` is skipped with that reason, or `no registry release lookups
here`, when `releases` is absent.

A provider calls `context.tools.run(tool)` and parses the output; the exit code is the provider's
to judge, since scanners exit non-zero when they find something. A local tool that only stands in
for CI (ruff, golangci-lint, Semgrep) checks `reportedInCi(reports, name)` first and returns
nothing when the `tolva-findings` SARIF already has a finding of that tool, so `sarif/*` reports it
once. A tool's own fix that edits byte ranges (Semgrep's `fix`, ruff's safe fixes, golangci-lint's
suggested fix) is kept on the signal as `ByteEdit`s, each with the text it replaces and the rest of
its lines; `byteEditsFix` applies them where those lines are now (at the offsets, or their one
occurrence once an earlier fix moved them) and refuses them once the text changed. A tool that takes files rather than a
directory (hadolint, shellcheck) runs as `withFiles(tool, paths)`, the declared requirement with
`{root}/<path>` arguments appended, so the files are part of the cached invocation. Line-based
findings are keyed by `anchored(findings, fs)`: the trimmed text of the line and its occurrence
among equal lines, so a finding keeps its fingerprint when lines above it move. The cli runs the tool so:

- **Resolve.** An executable `name` on the PATH whose `--version` output names the pinned version
  runs as is. A tool with `prebuilt` builds is looked up first in its package for this platform and,
  after the PATH, in its WebAssembly package, run through tolva's WASI runner as its own process;
  a package counts when it resolves from tolva's own location, has the pinned version, and its file
  has the SHA-256 embedded in tolva's release build for that version, or in a development build
  (none embedded) the one its `package.json` declares (`tolvaTool`), and then answers the same
  version probe; a package that fails the embedded checksum is refused, with the reason, instead of
  falling through ([the engine's distribution](../structure/metrics-engine.md#distribution)). Otherwise, when the owner config sets `tools.fetch: true`, the pinned package runs
  through its launcher (`npx --yes --package=<package>@<version> -- <name>`,
  `uvx --from <package>==<version> <name>`); a `binary` tool is never fetched. Anything else is
  missing, with the version found if any. Ranges and tags are refused.
- **Never from the repository.** PATH entries that are relative or inside the repository are
  dropped, and the tool and its launcher start in a scratch directory outside it, so neither a
  committed `node_modules/.bin` nor the repository's `.npmrc` or `uv.toml` decides what runs.
  A `binary` tool that finds its project from the working directory (golangci-lint, through
  `go list`) declares `cwd: 'root'` and starts in the checkout instead; the runner refuses it for a
  launched tool. A tool's `env` is set on every run and its `offlineEnv` only when fetching is not
  allowed, and both are part of the cached invocation: golangci-lint runs with `GOTOOLCHAIN=local`,
  so go.mod cannot pick a toolchain to download, and with `GOPROXY=off` unless `tools.fetch` (or
  `tools.fetchInCi` in CI) is set, so a go.mod needing a newer Go or a module missing from the
  cache fails the provider with go's reason (from the run's `stderr`) instead of reporting a clean
  run; since its findings also depend on the installed Go and the module cache, a cached run stays
  valid for a day (`cacheTtlMs`). Fetching is an owner
  setting only; the repository configuration cannot turn it on.
- **Run.** The commit's tree (the working tree, untracked files included, when checking it) is
  written to a fresh directory, the tool's `files` to a sibling directory (`{input}`), and the tool runs with the agent environment (no forge
  credentials) and a timeout; a timeout or a failure to start throws (see
  [provider failures](#provider-failures)).
  Checkout paths in stdout and written files are rewritten relative to the repository root.
- **Cache.** Outputs are cached under `$XDG_CACHE_HOME/tolva/tools` by tool, version, invocation
  (launcher, arguments, `files`), tree hash, and the SHA-256 of the resolved build (a package's
  file, or the executable the PATH finds), so a commit already measured is not measured again and
  another build of the same version does not reuse its results. A tool whose output depends on
  external data as well as the tree (an advisory database) declares `cacheTtlMs`; an entry older
  than that, by the time it was written, is a miss.
- **Version probes.** A `--version` answer is kept for a week under
  `$XDG_CACHE_HOME/tolva/tools/.probes`, keyed by the real path, size, inode, and modification time
  of the executable the PATH finds and of every file the launch names, and by the PATH, so the next
  process starts no tool to ask again and a replaced build is probed anew. Only answers are kept: a
  tool missing now is looked for again. A command the PATH does not have is missing without being
  started (not on Windows, where a launcher may be a `.cmd`).

Every command that measures gives modules a tool source, built the same way from the owner config
and the tree it measures (`toolSource` in the cli, backed by `System.tools`): `quality:check` (the
working tree, and the `--diff` base by revision), `quality:record` (the recorded commit),
`quality:fix` (the working tree before and after fixing), `stage:verify` (the head and the merge
base by revision, so a base measured before hits the cache), `stage:improve` (its worktree, when planning, re-checking a fix, and re-measuring a CI artifact), and
`repo:init`, `repo:decisions`, and `repo:ledger` (the default branch by revision). `repo:doctor` asks the same
source whether each tool can run; invocations of one tool that resolve apart (the engine's history
has no WebAssembly build) are listed once, with each `feature` that cannot run named on that line.

`quality:check --diff` and `stage:verify` measure a base once for every check of it. In one
process, the report is reused for ten minutes by the base tree, the modules, the config, history,
weights, selection, the tool environment, and the head's benchmark baseline and bundle. Across
processes it is kept for an hour under `$XDG_CACHE_HOME/tolva/tools/.base-reports`, keyed also by
the code tolva runs (the bundle's file, or every source file when run from source), and reused
only while each tool it asked about still can, or still cannot, run; an hour at most, and no longer
than any of those tools' `cacheTtlMs`. A report where a tool run or a provider failed is not kept,
nor is any report while an owner plugin, or a repository plugin resolved from the machine, is
loaded, since their code is not in the key. Both stores sit inside the tool cache and share its
budget.

In CI (`stage:verify --ci`) tools come from the PATH only: `tools.fetch` does not apply there, and
fetching needs `tools.fetchInCi: true` in the owner config. A CI job installs the tools it wants
at their pinned versions instead.

Test doubles: `toolsOf` in `@tolva/plugin/testing`.

**Keeping pins current.** A pin is a constant in its plugin. `releases` names where new versions are
published: the id of a release registry a plugin contributes (`releaseRegistries`, such as the
GitHub plugin's `github` or the ecosystems' `npm`, `pypi`, and `crates`) and the name there; an
`npx` or `uvx` tool defaults to the package its launcher fetches in the registry that declares that
launcher, and a `binary` tool must declare it. For tolva's own
plugins, `node scripts/tool-pins.ts` lists every tool requirement with its pin, launcher, and the
latest release each registry lists, and exits 1 when one is newer (2 when a lookup failed). The
`Tool pins` workflow runs it weekly and opens or updates an issue, and a test requires every
built-in requirement to be an exact pin with a release source.

### Ignore files

A tool that reads suppressions from the repository (advisories in `osv-scanner.toml`, fingerprints
in `.gitleaksignore`, rules in `.hadolint.yaml`) lets a change silence a finding instead of fixing
it. The module declares those files, and Verify reports what a change adds:

```ts
interface IgnoreFile {
  tool: string; // "osv-scanner"
  paths: string[]; // globs: ["**/osv-scanner.toml"]
  entries(content: string, path: string): string[]; // one stable line per ignore, scope included
  optIn?: string; // a key of the module's config that must be true for the tool to read the file
}
```

`stage:verify` reads every changed file an `ignoreFiles` glob matches at the merge base and the
head, and an entry the head lists that the base does not is a `transition/ignores-added` finding
([verdicts](verdicts.md)); since an entry carries its scope (an expiry, a path, a severity), a
widened ignore reads as a new one, while an edited reason alone does not. A file the part cannot
parse lists nothing. A part with `optIn` counts only when the base branch's config section of the
module sets that key to `true`: knip reads the repository's configuration only in the mode
`modules.unused.runRepositoryConfigs: true` turns on, while the safe mode runs with tolva's own
config, so in the safe mode the repository's knip ignores silence nothing and are not reported. The
built-in parts:

| Module            | Tool        | Files and entries                                                                                |
| ----------------- | ----------- | ------------------------------------------------------------------------------------------------ |
| `vulnerabilities` | OSV-Scanner | `osv-scanner.toml`: `[[IgnoredVulns]]`, `[[PackageOverrides]]` that ignore                       |
| `secrets`         | gitleaks    | `.gitleaksignore` fingerprints; `.gitleaks.toml` allow list items, `disabledRules`               |
| `container`       | hadolint    | `.hadolint.yaml`: `ignored`, `trustedRegistries`, rules overridden to `info`/`style`             |
| `workflows`       | actionlint  | `.github/actionlint.yaml`: `paths.<glob>.ignore`                                                 |
| `workflows`       | zizmor      | `zizmor.yml`: `rules.<audit>.ignore`, `rules.<audit>.disable`                                    |
| `shell`           | shellcheck  | `.shellcheckrc`: each `disable=` check                                                           |
| `lint`            | ruff        | `pyproject.toml` `tool.ruff`, `ruff.toml`: `ignore`, `exclude` (and `extend-`), per-file ignores |
| `patterns`        | Semgrep     | `.semgrepignore`: each pattern                                                                   |
| `unused`          | knip        | knip's JSON config or `package.json#knip`: `ignore*` lists, `exclude`, rules `off`; opt-in only  |

golangci-lint runs without the repository's configuration, so its exclusions silence nothing and
are not listed. Inline suppressions (`# shellcheck disable=`, `# zizmor: ignore[...]`,
`gitleaks:allow`, `# noqa`, `//nolint`, `nosemgrep`) are not read yet.

## Agent briefs

When a rule needs an agent, the brief is narrow: the signal, the files involved, the constraints
(behavior guard, size limit), and the verify command the result must pass. The agent is never asked
to find work. A brief runs as a bounded edit ([LLM boundaries](../structure/llm.md)).

`agentFix` narrows what Improve accepts from that edit:

```ts
interface AgentFixPolicy {
  changes?: 'tests'; // only test files may change; any other change rejects the fix at once
  batch?: number; // signals per pull request, most valuable first (default 5)
  remeasure?: string; // the CI artifact the signals come from, produced again in the worktree
  improved?(before: Signal, after: Signal): boolean; // a signal still there counts as resolved
}
```

A rule whose module reads a CI artifact is agent-fixed only with `remeasure`: its signals cannot be
re-detected from the worktree alone, so the re-check runs an ecosystem command that writes the
artifact again (today `tolva-coverage`, through `Ecosystem.coverage`) and re-runs the rule on it.
That command runs the tests, so a failing run fails the fix with its output; files the run leaves
in the worktree that git would commit are removed, and tracked files it changed restored, before
the fix is committed. Without such a command
a `changes: 'tests'` fix stands on `revise.test`, if set, and the pull request says the indicator
was not re-measured; any other fix is not accepted.

`coverage/lines` is the example: one file per pull request, least covered first, with its uncovered
line ranges in the signal; the brief asks for tests of the behaviour the file has today without
touching source files; and the fix passes when only test files changed, the tests pass, and the
file's uncovered line count fell in the re-measured report.

## Plugins

A plugin is a named package of modules and other parts (see [providers.md](providers.md)); tolva's
own modules are built-in plugins, one per module under `packages/plugins/checks/`, loaded the same
way as any other. Built-ins are loaded first, then owner plugins, then repository plugins. The
[plugin guide](../../guides/plugins.md) walks through writing one, with an example per category.

```ts
import { definePlugin, signalOf } from '@tolva/plugin';

export default definePlugin({
  name: 'tolva-plugin-example',
  modules: [exampleModule], // the Module contract above
});
```

`plugins:` in `.tolva/config.yml` (for one repository) or in the owner config (for every
repository) lists them, and every command that measures (`check`, `fix`, `improve`, `record`,
`verify`, `status`, `init`, `repo:modules`) loads them:

```yaml
plugins:
  - tolva-plugin-example # a package, resolved from the repository's node_modules
  - ./tools/tolva/rules.ts # a file in the repository; TypeScript runs through Node's type stripping
```

A plugin exports itself as the default export or as `plugin`. tolva checks its shape, and two
entries with one id in one category, such as two modules, are an error rather than a silent
override. Module settings and `false` to disable a module work for plugins as for built-in modules
(`modules.<id>` in the config).

Packages are named `tolva-plugin-<name>` or `@scope/tolva-plugin-<name>`. The contract and its
helpers (`definePlugin`, `signalOf`, `outputOf`, `fingerprint`, the `sourceFiles` provider, which
reads the ecosystems' `sourceExtensions`, with `isTestFile` and `isGenerated(path, ecosystems)`, which
skips the ecosystems' `generatedSuffixes`, and `withFiles`,
`anchored`, `reportedInCi`, and `byteEdit`/`byteEditsFix` for linters run as local tools) are the `@tolva/plugin` package, which has no dependencies;
`@tolva/core` re-exports it and checks at compile time that its schemas match. Plugin tests use the
test doubles in `@tolva/plugin/testing` (`signalsOf`, `memoryFs`, `reportsOf`, `toolsOf`,
`recordedTools`); the built-in plugins may use `@tolva/core/testing`, whose `signalsOf` runs a module
through the real check with its requirements.

Plugins also contribute forges, CI providers, agents, reviewers, update bots, ecosystems, and report
formats, each under its own field of `Plugin`. The default set is the plugins under
`packages/plugins/` (the check modules, forge `github`, agents `claude` and `codex`, reviewers
`coderabbit`, `copilot`, and `greptile`, update bots `dependabot` and `renovate`, ecosystems, CI providers, and report
formats); see
[providers.md](providers.md#plugins-and-built-ins).

### Repository rules

Checks only one codebase cares about need no plugin. `rules:` defines pattern rules, matched line by
line over a glob; each becomes `local/<id>` with its own indicator, and a `brief` makes its signals
agent-fixable:

```yaml
rules:
  - id: no-console
    summary: console.log left in source
    files: 'src/**/*.ts'
    pattern: 'console\.log\('
    severity: low # default low; aspect defaults to maintainability
    brief: Replace debug logging with the logger, or remove it.
```

### Trust

Plugin code runs with the permissions of whoever runs tolva. In CI the gate already runs the pull
request's code (its tests), so a plugin changed in the pull request is no new exposure there.

What a repository opts into is policy, and policy comes from merged code. Every command that acts
on a change reads `plugins:`, `rules:`, and module options such as
`modules.unused.runRepositoryConfigs` from the base branch, never from the working tree, so a pull
request that adds a plugin or opts itself in gets neither until it is merged:

| Command                                                                                        | Repository config from              |
| ---------------------------------------------------------------------------------------------- | ----------------------------------- |
| `stage:verify`, `stage:review`, `stage:land`, `stage:revise`                                   | The pull request's base branch      |
| `stage:improve`, `stage:learn`, `stage:decide`, `repo:decisions`, `repo:ledger`, `repo:init`   | The default branch                  |
| `quality:check --diff <base>`                                                                  | `<base>`                            |
| `quality:check`, `quality:fix`, `quality:record`, `repo:status`, `repo:modules`, `repo:doctor` | The working tree (local inspection) |

Improve's fix worktrees get the default branch's policy from the `stage:improve` that made them.

Repository plugins come from the same commit as the config that lists them. When the config was
read from a revision (`Config.repoRevision`), a relative plugin path is materialized from that
commit into a scratch directory (`runtime/plugin-revision`): the file, every file it reaches through
literal relative imports (`import`, `export ... from`, `import()`, `require()`), the assets it names
with `new URL('./…', import.meta.url)` when they exist, and the `package.json` of each directory
above them; the scratch directory links the checkout's `node_modules`. A relative import missing from
that commit, or a path leaving the repository, is refused with `cannot load plugin <path> from
<commit>: …`. Imports built at run time are not followed. A package specifier, and every bare import
inside a materialized plugin, still resolves through the `node_modules` on the machine: that code
is whatever was installed, not what the pull request or the base branch pins. Absolute paths load
as written. Commands that read the working-tree config load plugins from the working tree.

The daemon runs commands in a clone reset to the default branch, reads scheduler policy and limits
from `origin/HEAD`, and loads no repository plugins for itself. Running `check` without `--diff` in
a checkout of an untrusted pull request runs that pull request's plugins.

The available modules are listed in [catalog.md](../stages/improve/catalog.md).
