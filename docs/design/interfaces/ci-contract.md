# CI contract

Every measurement flows through one abstraction, so the loop pull request → CI measures → Verify
judges → the default branch records → signals → a new pull request is the same for every analyzer
and repository. A **producer** measures one thing and outputs one standard artifact; **`tolva
measure`** runs or collects every producer into a **measurement bundle**; `stage:verify`,
`quality:check`, and `quality:record` read the bundle instead of measuring again. tolva does not
care which CI produced it.

## Producers

A producer (`Producer` in `@tolva/plugin`, the `producers` plugin category) declares what it
measures, the artifact it outputs, and where it runs:

| Field           | Meaning                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------- |
| `id`, `summary` | The producer's name in the bundle manifest and the docs                                         |
| `side`          | `repository`: runs in the project's environment; `tolva`: tolva runs it through its tool runner |
| `artifact`      | The artifact name and format it writes (`tolva-coverage`, lcov or Cobertura)                    |
| `reports`       | Repository side: where its CI steps leave the report in the checkout                            |
| `steps`         | Repository side: the CI steps that write it, as YAML lines of the detected CI                   |
| `local`         | Repository side: commands that write it on a machine with the project's toolchain               |
| `tools`         | Tolva side: the pinned tools it runs, which give its version and why it cannot run here         |
| `run`           | Tolva side: runs through the tool runner and returns its artifact's files                       |

**Repository-side producers** must run where the project builds: tests and coverage, linters that
write SARIF, license listings, benchmarks. tolva registers five; the steps and report paths of
`tests`, `coverage`, and `sbom` come from the first ecosystem CI recipe that applies (`ciRecipes`),
so a language plugin contributes them by contributing its recipe:

| Producer   | Artifact         | Format                               | Read by                                                          |
| ---------- | ---------------- | ------------------------------------ | ---------------------------------------------------------------- |
| `tests`    | `tolva-tests`    | JUnit XML                            | Verify (failing tests), Improve (slow and flaky tests)           |
| `coverage` | `tolva-coverage` | lcov (`.info`) or Cobertura (`.xml`) | Improve (coverage gaps), Verify (coverage change)                |
| `findings` | `tolva-findings` | SARIF                                | Improve (lint, security, analysis findings; not tolva's own run) |
| `sbom`     | `tolva-sbom`     | CycloneDX, or a license listing      | Improve and Verify (dependency and vulnerability rules)          |
| `bench`    | `tolva-bench`    | tolva-bench JSON (below)             | Verify (benchmark regressions), Improve (performance indicators) |

`coverage` also has a `local` command, the ecosystem's coverage command Improve re-measures with;
`tolva measure` does not run repository code, so it collects that report but never runs the command
(the daemon reads repository-side artifacts from the commit's CI).
`findings` and `bench` have no built-in steps: whatever SARIF the repository's own CI writes, and
the [tolva-bench](#tolva-bench) file of its benchmark harness (`reports/bench.json` in the
checkout, or the measure action's `bench` input), are passed to the measure step. A report another
job writes, as tolva's own benchmark job does, reaches verify and record through `--artifacts`
beside `--bundle` (the actions' `artifacts` input): the bundle's artifacts come first.

**Tolva-side producers** are the analyzers tolva runs itself, on a checkout of the tree, with no
project toolchain: one per subcommand of the tolva-metrics engine (`tolva-metrics`,
`tolva-metrics:history`, `tolva-metrics:duplicates`, `tolva-metrics:graph`) and one per pinned local
tool (lizard, jscpd, knip, gitleaks, osv-scanner, …), derived from the tools the check modules
require, so a module that adds a tool adds its producer; `tolva-metrics:api`, the exported API
Verify diffs, and `tolva-metrics:behavior`, the entry points and test names of the trade-off's gains,
are registered on their own since no module runs them. Their outputs go into the bundle's
`tolva-tools` artifact. A plugin's producer with its own `run` (a benchmark harness, say) runs
first, through the same recording tool runner.

## The measurement bundle

`tolva measure [--out dir] [--rev rev] [--artifacts dir] [--ci]` measures `--rev` (the working tree
at HEAD by default) and writes a directory, `.git/tolva-measure` unless `--out` names one:

```
tolva-measure.json        the manifest
tolva-coverage/lcov.info  each repository-side artifact found, under its name
tolva-tests/junit.xml
tolva-tools/<sha256>.json each tool run: the invocation's output, keyed by the invocation
```

Repository-side reports are taken from the first source that has them: `--artifacts <dir>`
(`<name>/<files>`), the producer's report paths in the checkout when measuring HEAD, then the
commit's CI artifacts, except with `--ci` (the CI job that produces them). Tolva-side producers run
the check modules once through a recording tool runner, so every tool invocation the modules make,
including the ones they generate per repository, is kept.

The manifest:

| Field       | Meaning                                                                                                  |
| ----------- | -------------------------------------------------------------------------------------------------------- |
| `version`   | `1`; a consumer ignores a manifest of another version                                                    |
| `tolva`     | The tolva version that measured                                                                          |
| `commit`    | The commit measured                                                                                      |
| `tree`      | The tree measured: the commit's, or the working tree's (`dirty: true`) when it has changes               |
| `producers` | `{ id, side, artifact, version, durationMs, status: ran \| skipped, reason, source }` for every producer |
| `artifacts` | `{ name, files: [{ path, sha256 }] }` for every artifact in the bundle                                   |

A skipped producer says why: a tool that is not installed, a report that was not found where the
producer looked, a module that did not run it here.

### Consuming a bundle

`stage:verify`, `quality:check`, and `quality:record` take `--bundle <dir>`. The bundle's artifacts
replace `--artifacts`, and its tool runs answer the tool runner before it runs anything: a run is
taken from the bundle when the bundle measured the same tree (the same commit, for a tool that reads
history) and the same invocation, which is the key the tool cache uses, so a bundle is a cache that
travels between jobs. The API diff reads its engine runs the same way, from the head's and the
base's bundles. `stage:verify` and `quality:record` refuse a bundle of another commit.

A tool the bundle ran counts as available although it is not installed in the consuming job, so a
verify or record job needs no tools of its own, except where a comparison would see different tools
on its two sides:

- **The base of a pull request.** `stage:verify --bundle` looks for the `tolva-measure` artifact the
  merge base's CI uploaded (the measure job on the default branch; on GitHub Actions the verify job
  needs `actions: read` to download it). With it, both sides come from bundles, including the
  artifact-fed indicators (coverage, tests, SARIF, licenses), which the base reads from its own
  bundle; only `tolva-bench` comes from the head's run. When it is missing while a CI run of the
  merge base is unfinished, as for a pull request verified right after a merge, Verify waits for
  that run up to `--base-wait` seconds (default 600, inside the verify job's 15-minute timeout); the
  report says which source the base's artifact indicators came from. Without it, those indicators are unmeasured
  on the base, which is measured in the same job with the tools installed there, and the head's
  bundle is used only as a cache, so both sides see the same tools; install them in the
  verify job until the default branch has bundles.
- **`quality:check --diff`** measures the base in the job, so the head's bundle is a cache only.

## Licenses in the SBOM

Generate `tolva-sbom` from installed packages: scanners read licenses from them, and most lockfiles
carry none. syft reads a pnpm project from `pnpm-lock.yaml` even after install, so its licenses stay
mostly unknown; tolva then reports one signal for the SBOM instead of one per package, pointing to
`tolva repo:init`. For pnpm the gate workflow instead runs `pnpm licenses list --json --recursive`,
which reads each installed package's `package.json` and runs no package scripts, and passes the file
to the gate action's `licenses` input; the action converts it (`quality:sbom`) and keeps it as
`tolva-sbom` in CycloneDX JSON. `@cyclonedx/cyclonedx-npm` was rejected because it reads npm's tree
only, and `@cyclonedx/cdxgen` because it is a large tool that may run package managers and their
scripts to resolve a project.

The same listing step, with its own report format, replaces syft where it cannot see licenses. Each
runs after the tests and executes no project or dependency code:

| Ecosystem | Listing step                                                                         | Format               | Why it runs no project code                                                                                                   |
| --------- | ------------------------------------------------------------------------------------ | -------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| pnpm      | `pnpm licenses list --json --recursive`                                              | `pnpm-licenses`      | reads each installed package's `package.json`; no lifecycle scripts                                                           |
| Cargo     | `cargo metadata --format-version 1 --locked`                                         | `cargo-metadata`     | resolves `Cargo.lock` and reads the packages' `Cargo.toml` (`license`); builds nothing, so no build script or proc macro runs |
| pip, uv   | `python -m pip inspect`; uv: `uvx pip --python .venv/bin/python inspect`             | `pip-inspect`        | reads each installed `*.dist-info/METADATA` (`License-Expression`, `License`, license classifiers); imports no package        |
| Go        | `go mod download -json`, then jq copies each module's root license files             | `go-module-licenses` | fetches and unpacks the required modules; loads no package, so neither the build, cgo, nor `go list` runs                     |
| Bundler   | `tar -xOf <gem> metadata.gz \| gzip -dc` for each `vendor/bundle/ruby/*/cache/*.gem` | `gem-metadata`       | copies the YAML specification out of each `.gem` archive Bundler installed; runs neither Ruby, Bundler, nor the Gemfile       |

syft reads Cargo projects from `Cargo.lock`, which has no licenses, and Python only from what lies in
the scanned directory: a pip install into the runner's interpreter leaves just `requirements.txt`.
`cargo metadata` downloads the locked packages the build did not need (other targets) to read their
manifests, so it runs without `--offline`; workspace members and path dependencies (no `source`) are
the repository's own code and left out, and the deprecated `MIT/Apache-2.0` is read as
`MIT OR Apache-2.0`. `pip inspect` is part of pip, so no extra tool is installed; `pip-licenses` was
rejected because it has to be installed into the environment it lists. Distributions installed from
a local directory (PEP 610 `dir_info`, as `pip install -e .` and `uv sync` install the project) are
left out. Starting the interpreter still processes the environment's `.pth` files, as every Python
start does, after the test step has already run the project in that job.

syft reads Go projects from `go.mod` and Ruby from `Gemfile.lock`, neither of which has licenses. Go
modules declare no license, so tolva recognizes the license files themselves: `go-licenses` was
rejected because it loads packages through `go list`, which may run cgo on project files. `go mod
download` with no arguments fetches the modules `go.mod` requires (all of them from `go 1.17` on) into
the module cache and unpacks them; the step lists the `LICENSE*`, `COPYING*`, and `UNLICENSE*` files at
each module's root with their text, and `quality:sbom` matches each text against the licenses it
recognizes with certainty (MIT, Apache-2.0, BSD-2/3/4-Clause, ISC, 0BSD, MPL-2.0, the GPL, LGPL, and
AGPL versions, Unlicense; `spdxOfLicenseText` in `@tolva/plugin`). Several files, or several
licenses in one file, are joined with AND; a module with a file whose text matches none, or without a
license file, has no license, so `licenses/unknown` reports it instead of a guess. A full GNU license
text is read as `-only`, since the text cannot say whether the module chose a later version; only the
"either version N … or any later version" notice reads as `-or-later`. Modules `go.mod` replaces with
a local directory are the repository's own code, and `go mod download` skips them.

An installed gem's `specifications/*.gemspec` is Ruby, and `bundle exec`, `bundle list`, and
`bundle cache` evaluate the Gemfile, which is repository code. Bundler keeps every gem it installs as
a `.gem` archive under `vendor/bundle/ruby/<version>/cache/` (where setup-ruby's `bundler-cache`
installs and caches, running `bundle clean` when the lockfile changed), and each archive carries the
same specification as YAML in `metadata.gz`. The step copies those out with tar and gzip, and tolva
parses the YAML as data: `licenses` lists the licenses the gem may be used under, so each is an
alternative. Gems from git or path sources and default gems Bundler did not install have no archive
and are left out.

## tolva-bench

Benchmarks, in a format of tolva's own since no standard one carries a base and a head measured
together: one or more `.json` files, each

```json
{
  "version": 1,
  "commit": "<head sha>",
  "benchmarks": [
    {
      "name": "engine/metrics",
      "unit": "ms",
      "value": 150.4,
      "samples": 10,
      "stddev": 3.5,
      "better": "lower"
    }
  ],
  "base": {
    "commit": "<merge base sha>",
    "benchmarks": [
      {
        "name": "engine/metrics",
        "unit": "ms",
        "value": 187.7,
        "samples": 10,
        "stddev": 0.6,
        "better": "lower"
      }
    ]
  }
}
```

`value` summarizes `samples` measurements (a median or a mean) in `unit`, `stddev` is their
standard deviation in the same unit, and `better` says which way is an improvement; `commit` is
optional. Timings depend on the machine, so a benchmark is compared only with the base measured
beside it: `base` holds the same benchmarks of the pull request's merge base, built and run in the
same job on the same runner, ideally taking turns with the head. On the default branch the file has
no `base`, and `quality:record` records the head's values. A file that is not this shape is
ignored.

The generic `bench` module reads every file of the artifact, for any repository and any harness
that writes it:

- `bench/result:<name>` is one informational performance-efficiency indicator per head benchmark,
  in its unit and direction: recorded, charted, and shown in the trade-off with the base's value
  (the base tree reads the file's `base` as its own benchmarks), never judged by itself.
- `bench/regression` signals each head benchmark worse than its base by more than
  `modules.bench.threshold` percent of the base value (default 10) and by more than
  `modules.bench.noise` standard deviations of the difference, `sqrt(stddev_head² + stddev_base²)`
  (default 2). Verify raises each new signal as a `bench/regression` finding, fingerprinted by the
  benchmark's name, whose default effect is decide ([verdicts](verdicts.md)).

A benchmark's `name` is stable across commits: it names the indicator and the regression's
fingerprint, and the comparison pairs head and base by it (`compareBenchmarks` in
`@tolva/plugin`, which code that measures both itself calls too).

tolva's own CI produces it for the engine (`scripts/bench-engine.ts`,
[metrics engine](../structure/metrics-engine.md#the-performance-loop)). Another harness converts its
output: criterion's `estimates.json`, divan's or pytest-benchmark's JSON, `go test -bench` lines,
or hyperfine's `--export-json` carry a central value and a spread per benchmark.

A repository satisfies the contract when its CI publishes the artifacts it can produce. Missing
artifacts disable the rules that need them and show up as a conformance signal.

## Where tolva reads them

tolva reads a commit's artifacts from the CI providers it detects for the repository, in order
(`CiProvider.artifacts`, [providers](providers.md#ciprovider)); `--artifacts <dir>` reads a local
directory of `<name>/<files>` and `--bundle <dir>` a bundle instead. An artifact not uploaded under
its own name is read from the commit's `tolva-measure` bundle, so the owner's machine and the
daemon read bundles without changes.

- **GitHub Actions**: an artifact uploaded under the name, from the commit's completed workflow runs,
  through the forge's credential. The gate action uploads them.
- **CircleCI**: files a job stored under the name as a path prefix, from the commit's newest
  pipeline that stored any, following the listings' pages; a path two parallel nodes both stored is
  kept once per job and node. The generated config stores them; a job of the repository's own
  stores them with steps like:

  ```yaml
  - store_artifacts:
      path: coverage/lcov.info
      destination: tolva-coverage/lcov.info
  - store_artifacts:
      path: reports/junit.xml
      destination: tolva-tests/junit.xml
  ```

  A private project needs a CircleCI API token, `ci.circleci.token` in the owner config or
  `CIRCLE_TOKEN`; `ci.circleci.project` overrides the project slug taken from `origin`
  (`gh/<owner>/<name>`). The token is only sent to CircleCI and never reaches an agent.

### Logs of failing checks

Besides artifacts, a CI may offer the logs of the jobs behind the failing checks on a commit
(`CiProvider.failedLogs`, [providers](providers.md#ciprovider)). Only Revise reads them, to hand a
failing pull request's job logs to its repair agent
([revise](../stages/revise.md#repairing-failing-checks)). A log is untrusted data from outside
tolva:

- it is read with the forge's or the CI's credential inside tolva; no agent receives a token;
- secrets are masked before it is written anywhere (`redactSecrets` in `@tolva/core`: the
  environment's secret values, tokens by their shape, `Authorization` headers, URL credentials,
  secret-named variables, private keys), and each log is capped at its last 4 MiB;
- it is written to a scratch directory outside the worktree, in the run's managed temp directory,
  and removed after the task, so it is never committed;
- its text never goes into a prompt: the task names the files, which the agent reads as data.

GitHub Actions and GitLab CI offer them; CircleCI and Bitbucket Pipelines do not yet.

## CI templates and actions

`tolva repo:init` (and `--update`) writes three jobs, from the CI plugin's workflow (`CiWorkflow`) and
the repository-side producers' steps:

| Job       | Runs on                      | What it does                                                                                                                |
| --------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `measure` | every pull request and push  | the producers' steps (tests with JUnit and coverage, the SBOM), then `tolva measure`; uploads the bundle as `tolva-measure` |
| `verify`  | pull requests                | `stage:verify --ci --bundle`: posts `tolva/verify` and the report                                                           |
| `record`  | pushes to the default branch | `quality:record --bundle`: appends the commit's indicators to `tolva/history`, one run at a time                            |

On GitHub Actions each job is one composite action, SHA-pinned by init to one tolva release, with
only the permissions its job needs (`contents: read` to measure; `statuses` and `pull-requests:
write` to verify, with `actions: read` for the base's bundle; `contents: write` and
`pull-requests: read` to record):

```yaml
- uses: tolva-dev/tolva/actions/measure@<sha> # vX.Y.Z
  with:
    lcov: coverage/lcov.info # whichever reports the job produces
    junit: reports/junit.xml
    sarif: reports/lint.sarif
    sbom: reports/licenses.json # a CycloneDX SBOM or a license listing
- uses: tolva-dev/tolva/actions/verify@<sha> # in the verify job; `bundle`, `token` optional
- uses: tolva-dev/tolva/actions/record@<sha> # in the record job; `bundle`, `token` optional
```

The measure action measures the pull request's head, not the merge commit the job checks out, since
that is the commit Verify judges. The verify and record actions download the run's `tolva-measure`
artifact unless `bundle` names a directory.

On CircleCI init writes `.circleci/tolva.yml`, orb-free, with every image pinned by digest. A `test`
job runs the ecosystem recipe's commands in an image of its runtime and stores the reports with
`store_artifacts` under the contract's names (and `store_test_results`); `measure` waits for it
whether it passed or failed and runs `tolva measure`, which reads those reports back from the
commit's CircleCI artifacts, persists the bundle to the workspace, and stores it as `tolva-measure`;
`verify` (branches other than the default) and `record` (the default branch, in a `serial-group`)
attach the workspace and run `stage:verify --ci --bundle` and `quality:record --bundle`. The jobs
run tolva with `npx @tolva/cli@<version>` and read `GH_TOKEN` and `CIRCLE_TOKEN` from the `tolva`
context, which builds of pull requests from forks do not get.

On GitLab CI init writes `.gitlab/ci/tolva.yml` for `.gitlab-ci.yml` to include, every image pinned
by digest. `tolva-test` runs the recipe's commands in a Docker official image of its runtime and
keeps the reports under the contract's names as job artifacts; `tolva-measure` runs in merge request
pipelines and on the default branch, whether the tests passed or failed, takes those reports through
`needs` (`--ci --artifacts .`), measures the merge request's head
(`CI_MERGE_REQUEST_SOURCE_BRANCH_SHA` in a merged results pipeline), and keeps the bundle as the
`tolva-measure/` job artifact; `tolva-verify` (merge request pipelines) and `tolva-record` (the
default branch, in the `tolva-history` resource group) run `stage:verify --ci --bundle` and
`quality:record --bundle` from it. The base's bundle is read back from the default branch's
pipeline through the forge's API. The jobs read `GITLAB_TOKEN` from the project's CI/CD variables,
which pipelines of merge requests from forks do not get.

On Bitbucket Pipelines init writes `.bitbucket/tolva-pipelines.yml`, whose step definitions and
pipelines go into `bitbucket-pipelines.yml`, every image pinned by digest. `tolva-test` runs the
recipe's commands in a Docker official image of its runtime and keeps the reports under the
contract's names as step artifacts; a failure of its own does not stop the pipeline (`on-fail:
strategy: ignore`). `tolva-measure` runs in pull request pipelines and on the default branch, reads
those reports (`--ci --artifacts .`), measures `BITBUCKET_COMMIT`, keeps the bundle as the
`tolva-measure/` step artifact, and uploads the reports and the bundle to the repository's Downloads
as `tolva-<commit>.zip`, since Pipelines offers no API to read step artifacts; `tolva-verify` (pull
request pipelines) and `tolva-record` (the default branch, in the `tolva-history` concurrency group)
run `stage:verify --ci --bundle` and `quality:record --bundle` from it. The base's bundle is read
back from the default branch commit's archive in Downloads. The steps read `BITBUCKET_TOKEN`, a
repository access token, from a secured repository variable, which pipelines of pull requests from
forks do not get.

### The CI package

The commands a CI job runs live in their own package, `@tolva/ci`, with its own binary,
`tolva-ci`: `quality:measure`, `quality:check`, `stage:verify --ci`, `quality:record --bundle`, and
`quality:sbom`. It holds the commands and their help, nothing else; the runtime (configuration, git,
the forge, the tool runner, measurement bundles, the plugin registry) is `@tolva/runtime`, which
both binaries bundle. `@tolva/cli` lists the same commands from `@tolva/ci`, so `tolva
quality:measure` and `tolva-ci quality:measure` are one implementation with the same options.

| Rule                                  | Enforced by                                                                                                                         |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Nothing below imports `@tolva/cli`    | `no-restricted-imports` for `packages/ci` and `packages/runtime`; the runtime does not import `@tolva/ci` either                    |
| No daemon, notify step, or agent edit | `no-restricted-imports` of `runtime/daemon`, `notify`, `edits`, and `rank` in `packages/ci`, and a test over the bundle's inputs    |
| Size and startup                      | `pnpm --filter @tolva/ci budget` in CI, after the build: the bundle within 1.6 MB and the median `tolva-ci --version` within 800 ms |

`stage:verify`'s agent judges (intent, runtime cases, the work type) stay optional parts of the gate,
so the built-in plugin list, with its agent runners and notifiers, is still in the bundle; the
judges run only when the owner configures them and an agent is on the `PATH`, as before.

The actions in this repository (`actions/measure`, `verify`, `record`, and the root gate action)
build and run `tolva-ci` from their checkout. The templates `repo:init` writes for CircleCI, GitLab
CI, and Bitbucket Pipelines keep `npx @tolva/cli@<version>`: npm trusted publishing takes a package
only once it exists, so the release publishes `@tolva/ci` from the first release after a maintainer
publishes it once, and until then a template naming it would fail. The package name is one constant
(`tolvaReferences` and `tolvaNpx` in `@tolva/plugin`), so the templates switch with one change once
`@tolva/ci` is on npm ([#479](https://github.com/tolva-dev/tolva/issues/479)); the commands and their output are the same either way.

### The one-step gate action

The root action stays for a repository that adds tolva as the last step of an existing CI job:

```yaml
- uses: tolva-dev/tolva@v0
  with:
    lcov: coverage/lcov.info # whichever reports the job produces
    junit: reports/junit.xml
    sarif: reports/lint.sarif
    licenses: reports/licenses.json # pnpm, Cargo, pip, Go, Bundler: kept as tolva-sbom
```

On a pull request it runs `stage:verify --ci` against the reports and posts the `tolva/verify`
status and report; on a push to the default branch it uploads the reports under the artifact names
above, for the owner's machine to read later. It measures inside `stage:verify` rather than through a
bundle; its inputs and behaviour are unchanged. The repository never wires tolva's internals.

## What runs where

CI holds the gates; everything else runs on the owner's machine.

| Work                                                        | Where | Why                                                                              |
| ----------------------------------------------------------- | ----- | -------------------------------------------------------------------------------- |
| Lint, tests, build, audit                                   | CI    | Clean environment, results everyone can see                                      |
| Measure (`tolva measure`)                                   | CI    | The project's environment for repository-side producers; one bundle per commit   |
| The gate: deterministic Verify (`stage:verify --ci`)        | CI    | A verdict on every pull request, requirable by branch protection                 |
| Record of the default branch (`quality:record`)             | Both  | The record job, or the daemon from `tolva measure` in its clone                  |
| Reviews: code review and dependency review (`stage:review`) | Local | Agents, cost, and no agent tokens in CI; advisory unless land rules require them |
| Land, Revise, Improve, Build, init                          | Local | Write access and agents stay on the owner's machine                              |

The gate posts a status and a comment; it never pushes, merges, or holds agent credentials; the
record job pushes only `tolva/history`. The daemon records the same way in its clones: it runs
`tolva measure` into the clone's git directory and `quality:record --bundle` from it, which reads the
repository-side artifacts from the commit's CI and runs the tolva-side producers itself. Pull
requests from forks get the report in the job summary when the token cannot write.
