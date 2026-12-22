# Packages

A monorepo holds several packages below its root: the members of a pnpm, npm, or yarn workspace,
the crates of a Cargo workspace, the modules of a `go.work`, the subprojects of a Gradle build or
the modules of a Maven reactor. tolva measures the repository as a whole, as it always has, and
each package as a unit of its own, so a package that decays is visible even when the totals hold.

A repository without packages behaves exactly as before: no `packages` key, no package output, no
package history.

## Model

```
Repository               the whole tree; measured, recorded, and judged as before
  └─ Package             a directory below the root with a name, and the packages it depends on
       └─ Aspects        the same aspects and indicators, measured over the package's files
```

A package is `{ name, path, dependsOn }`:

- `path` is the directory relative to the root (`packages/cli`); packages may nest, and a file
  belongs to the deepest package that contains it.
- `name` is what the manifest calls it (`@tolva/cli`, a crate name, a Go module path, a Gradle
  project path, a Maven artifact id), or the path when nothing names it. Names are unique; the
  history is keyed by them, so a package that moves keeps its history.
- `dependsOn` lists the other packages of the repository it depends on, from its manifest;
  dependencies outside the repository are left out.

## Declaring packages

Packages are opt-in, in `.tolva/config.yml`:

```yaml
packages:
  detect: true # the workspaces the ecosystems find (default true)
  include: [tools/*] # globs of further package directories
  exclude: [examples, site] # globs of directories that are not packages
  overrides:
    '@tolva/cli': # by name or by path
      modules: { complexity: { maxCcn: 15 } }
      weights: { maintainability: high }
```

- **Detection is an ecosystem's job.** An [ecosystem](../interfaces/providers.md#ecosystem) may
  read its workspace manifest (`workspacePackages(fs)`) and return the packages it declares with
  their names and internal dependencies: `pnpm-workspace.yaml` and `package.json` `workspaces`
  (javascript), `[workspace] members` of `Cargo.toml` (rust), `use` of `go.work` (go),
  `include` of `settings.gradle(.kts)` and `<modules>` of `pom.xml` (jvm). The core only merges
  what they return; no workspace format is named outside its plugin.
- **`include`** adds directories by glob (a directory matches when it holds a file); their name is
  their path unless a detector named the same directory.
- **`exclude`** removes packages by path glob, after detection and `include`.
- The root itself is never a package: what lies outside every package counts only at the
  repository level.
- Both revisions of a change are resolved under the base's configuration, like every other
  setting a change could use to grade itself ([trust](../interfaces/modules.md#trust)).

## Per-package overrides

An override applies to one package's evaluation, never to the repository level:

- **`modules`**: module options merged over the repository's `modules` (a complexity budget, a
  coverage target, a license allow-list). The package's rules of that module are detected again
  with the merged options; providers and tools are not run again.
- **`weights`**: aspect weights over the purpose's, which set the package indicators' tolerances.

Owners, land rules, and work settings per package are follow-ups (below).

## Measuring a package

Providers run once per commit, as before: a tool never runs once per package. Package indicators
are derived from the repository's findings:

- **Rules that count signals** count the signals whose file (`location.path`, or a `file` target)
  lies in the package; every package has the indicator, at zero when none of its signals lie in
  it. Signals without a file, such as a repository or lockfile finding, count only at the
  repository level.
- **Metric rules** give a package value only when the metric says how to compute it over a subset
  of files (`metric.within(input, inPackage)`): coverage over the package's lcov records, size and
  complexity totals over its measured files. A metric without `within`, or a series, is left out
  of package reports. `parts` keyed by path are kept for the package's own files.
- **Status, drawdown, and trend** are evaluated as for the repository, against the package's own
  history and weights.

## History

`indicators.jsonl` keeps one line per recorded commit. A line of a repository with packages adds
`packages`, the package values by name:

```jsonc
{
  "commit": "4d5e6f7",
  "recordedAt": "…",
  "values": { "coverage/lines": 81.2 }, // the repository, unchanged
  "packages": { "@tolva/cli": { "coverage/lines": 78.4 } },
}
```

Readers that do not know `packages` see the same lines as before. A package's series is its values
in the lines that have them; a new package starts with no history, so its first value is its
high-water mark.

## Reports

- **`quality:check`** adds `packages` to the result: per package its name, path, `dependsOn`, and
  its aspects with the indicators and signals in it. With `--diff`, each package is compared with
  the same package at the base, so its indicators carry `base` and `baseStatus` and its signals
  `new` or `unchanged`. The table lists, per package, its indicators that are not `ok` or moved.
- **`quality:record`** writes the package values to the history line, and reports how many
  packages it recorded.
- **`stage:verify`** scopes packages to the change: the packages that hold a changed file, then,
  transitively, the packages that depend on one of them. Only those appear in its report, in a
  "Packages" section: per package whether it was touched or is a dependent, its indicators that
  moved, its breaches, and its new signals. The verdict is still decided by the repository-level
  indicators; a package breach is reported, not yet gating (below).

## Compatibility

- No `packages` key: detection never runs, reports have no `packages` field, history lines no
  `packages` field, and the verify report no "Packages" section.
- Package indicators do not change the repository's: the repository level is measured exactly as
  before, packages or not.
- The history format only gains an optional field; an older tolva reads a newer line.

## Follow-ups

- **Package breaches in the verdict**: a package indicator newly in breach as a verify finding
  under the verdict rules, and package areas (`package:<name>`) for verdict and land rule matching.
- **Work targeting a package**: `stage:improve`, review, and `quality:check --package` limited to
  one package; Improve ranking per package.
- **Independent releases**: `stage:release` versioning and tagging each package on its own
  (`<name>@<version>` tags, notes per package from its touched commits).
- **Owners and land rules per package**, and work settings in `overrides`.
- **Trade-off and trends per package** in `quality:tradeoff`, and package `indicator/value`
  events in the run log.
- **Web UI**: the package level under the repository.
