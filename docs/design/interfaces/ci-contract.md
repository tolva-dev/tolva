# CI contract

CI does the deterministic work that must run in a clean environment and publishes the results in
standard formats. tolva reads those results; it does not care which CI produced them.

## Artifacts

| Artifact name    | Format                               | Read by                                                          |
| ---------------- | ------------------------------------ | ---------------------------------------------------------------- |
| `tolva-tests`    | JUnit XML                            | Verify (failing tests), Improve (slow and flaky tests)           |
| `tolva-coverage` | lcov (`.info`) or Cobertura (`.xml`) | Improve (coverage gaps), Verify (coverage change)                |
| `tolva-findings` | SARIF                                | Improve (lint, security, analysis findings; not tolva's own run) |
| `tolva-sbom`     | CycloneDX                            | Improve and Verify (dependency and vulnerability rules)          |
| `tolva-bench`    | tolva-bench JSON (below)             | Verify (benchmark regressions), Improve (performance indicators) |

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
directory of `<name>/<files>` instead.

- **GitHub Actions**: an artifact uploaded under the name, from the commit's completed workflow runs,
  through the forge's credential. The gate action uploads them.
- **CircleCI**: files a job stored under the name as a path prefix, from the commit's newest
  pipeline that stored any; a path two parallel nodes both stored is kept once per job and node.
  `tolva repo:init` lists the steps in its pull request:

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

## The gate action

One entry point, added as the last step of a repository's existing CI job:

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
above, for the owner's machine to read later. The repository never wires tolva's internals.

## What runs where

CI holds the gates; everything else runs on the owner's machine.

| Work                                                        | Where | Why                                                                              |
| ----------------------------------------------------------- | ----- | -------------------------------------------------------------------------------- |
| Lint, tests, build, audit                                   | CI    | Clean environment, results everyone can see                                      |
| The gate: deterministic Verify (`stage:verify --ci`)        | CI    | A verdict on every pull request, requirable by branch protection                 |
| Reviews: code review and dependency review (`stage:review`) | Local | Agents, cost, and no agent tokens in CI; advisory unless land rules require them |
| History, Land, Revise, Improve, Build, init                 | Local | Write access and agents stay on the owner's machine                              |

The gate posts a status and a comment; it never pushes, merges, or holds agent credentials. Pull
requests from forks get the report in the job summary when the token cannot write.
