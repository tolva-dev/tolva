# Runtime methods

Methods that run the application and observe what it does. They catch what static methods cannot:
wrong behavior that still compiles, passes lint, and passes the tests someone happened to write.

| Method                     | What runs                                                     | Fails when                                      | Best for                                  |
| -------------------------- | ------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------- |
| Behavior verification      | Cases derived from the diff and spec, against the running app | A case does not meet its expected result        | Build, external changes                   |
| Differential testing       | The same inputs against base and head                         | Outputs differ where no difference was intended | Improve, refactoring, dependency updates  |
| Existing end-to-end suites | The repository's e2e tests                                    | Any failure                                     | Every change touching covered flows       |
| Visual comparison          | Screenshots of affected screens on base and head              | Unintended visual differences                   | UI changes, CSS and component updates     |
| Generated properties       | Property-based or fuzz tests written for changed functions    | A counterexample is found                       | Parsers, calculations, data transforms    |
| Smoke run                  | Start the app or CLI and exercise its entry points            | It fails to start or a basic command fails      | Dependency updates, configuration changes |
| Preview deploy             | Deploy head to a preview environment and health-check it      | Deploy or health checks fail                    | Infrastructure and deployment changes     |

## Status

| Method                     | Status                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------- |
| Behavior verification      | First slice: [claim cases](#claim-cases) declared on the base branch                  |
| Differential testing       | First slice: [differential checks](#differential-testing) declared on the base branch |
| Existing end-to-end suites | Through CI, as `ci/failed` findings                                                   |
| Visual comparison          | Not yet ([#264](https://github.com/tolva-dev/tolva/issues/264))                       |
| Smoke run                  | First slice: [smoke checks](#smoke-run) declared on the base branch                   |
| App setup, agent cases     | Not yet ([#266](https://github.com/tolva-dev/tolva/issues/266))                       |
| Generated properties       | Not yet                                                                               |
| Preview deploy             | Not yet                                                                               |

## Claim cases

The first runtime method `stage:verify` runs: executable cases for the claims of `goal` and
`invariant` [features](../../model/features.md), kept next to the feature as
`.tolva/features/<id>.cases.yml`:

```yaml
- claim: Cancelling an unknown id exits non-zero and prints the API error.
  run: node bin/orders.js cancel nope # a shell command, run at the worktree root
  exit: 1 # expected exit code, 0 when left out
  stderr: not found # text the stream must contain; `stdout` likewise
  timeoutSeconds: 30 # per case; `verify.runtime.timeoutSeconds` (60) otherwise
```

`claim` is the exact text of a claim of that feature; a case naming none is listed in the report
and not run. `.tolva/config.yml` may give a setup command, run once in each worktree before its
cases (with a ten-minute timeout), such as installing dependencies:

```yaml
verify:
  runtime:
    setup: pnpm install --frozen-lockfile
    timeoutSeconds: 60
```

1. Read the features and their cases from the base branch.
2. Check out the head in a temporary worktree, run the setup, then each case one after another.
3. For `goal` features, do the same on the base, so progress is a change between the two.
4. Report `features/claim-broken` for each failing `invariant` claim (`block` by default) and
   `features/claim-progress` for each `goal` claim the change made pass or fail (`inform`).

A setup that fails skips the cases with that reason, as does an opted-out machine (below). The
report has a **Claim cases** section with every case's result on head and base.

Each claim's result on each side is recorded as a `claim/result` event on the pull request head, and
each smoke check's as a `smoke/result` ([run log](../../structure/run-log.md#kinds)); a failed setup
records `error` for what it kept from running, and an opted-out machine records nothing.
`quality:record --runtime` runs the same cases on each recorded default-branch commit and records
them on the repository, which is what `operate:features` and the web UI show per claim.

### Trust

Running a case runs the pull request's code; that is the point of a runtime method. tolva bounds
what it runs and with what:

- **Commands come from the base branch.** The cases, their claims, and `verify.runtime` are read from
  the base branch like the rest of the [policy](../../structure/reconcile.md#snapshot); a pull
  request that adds or edits a case changes what runs only after it is merged. The code those
  commands execute is the head's.
- **The agent environment.** Commands get the environment an agent gets: no forge credentials, no
  variables named like tokens or secrets, and a PATH without entries inside the repository.
- **A fresh worktree and a timeout** per command, removed afterwards. Each command runs in its own
  process group (on POSIX): a timeout stops everything it started, and processes it leaves running
  in the background, such as a server it started to probe, are stopped when it exits.
- **The owner opts in per machine.** Under `stage:verify --ci` the cases run in CI's sandbox. Run
  locally, they need `runtime.local: true` in the owner config; otherwise they are reported as
  skipped. A machine that verifies pull requests from strangers should leave it off or run in a
  sandbox.

[Smoke checks](#smoke-run) and [differential checks](#differential-testing) run by the same runner
under the same rules.

## Smoke run

The first slice: smoke checks declared in the base branch's `.tolva/config.yml`, each a command
exercising an entry point of the app or CLI, such as its `--help` or a start followed by a request
to a health endpoint:

```yaml
verify:
  runtime:
    setup: pnpm install --frozen-lockfile
    smoke:
      - name: cli help
        run: node bin/cli.js --help
        expect: { exit: 0, stdout: Usage } # exit 0 when left out; stdout must contain the text
      - name: health
        run: node server.js & sleep 2; curl -fsS localhost:3000/health
        expect: { stdout: ok }
        timeoutSeconds: 30 # `verify.runtime.timeoutSeconds` (60) otherwise
```

1. Run the setup and every smoke check in a worktree of the head, after the claim cases.
2. Run the checks that failed on the head again on the base (with its setup), next to the `goal`
   cases.
3. Report `runtime/smoke-failed` for each check failing on the head: `block` by default when it
   passed on the base, `inform` when the base fails it too.

The report has a **Smoke checks** section with each check's result on the head, and on the base
for those the head failed. A failing setup or an opted-out machine skips the checks with that
reason, as it does the claim cases.

Not yet: selecting smoke checks by origin ([selection](selection.md) runs them for dependency
updates and unused-code removals; today they run on every change when declared), and drafting them
in `repo:init` from bin entries, CLI help, and start scripts.

## Behavior verification

1. Derive cases from the diff, plus the acceptance criteria for Build changes.
2. Start the application the way `.tolva/config.yml` describes.
3. Run each case and record commands, inputs, outputs, and screenshots where relevant.
4. Judge each case pass or fail against its expected result.

Steps 2 and 3 are scripts; an agent writes the cases and judges results that are not exact matches.
Today people write the cases and the judgment is exact ([claim cases](#claim-cases)).
Cases and recordings are kept so a person can rerun any of them, and a later head can reuse the
cases that still apply.

## Differential testing

The strongest evidence for behavior-preserving changes: run base and head on the same inputs
(recorded requests, CLI invocations, fixture files, generated inputs) and compare outputs after
normalizing noise such as timestamps and ordering. Any unexplained difference fails an Improve
change and is filed as a Build idea.

The first slice: differential checks declared in the base branch's `.tolva/config.yml`, each a
command run on base and head for every input:

```yaml
verify:
  runtime:
    setup: pnpm install --frozen-lockfile
    differential:
      - name: format
        run: node bin/fmt.js {input} # `{input}`: the input's path, quoted
        inputs: 'fixtures/*.md' # a glob or a list of globs and paths on the base branch
        compare: stdout # exit code and stdout
        normalize:
          - { pattern: '\d+ms', replace: '<ms>' } # every match, `^`/`$` per line, `$1` groups
          - { text: 'Generated by', replace: '' } # a plain text, every occurrence
      - name: build
        run: node bin/build.js --out {out} # `{out}`: an empty directory, quoted
        compare: files # exit code and every file written to `{out}`
        timeoutSeconds: 120 # `verify.runtime.timeoutSeconds` (60) otherwise
```

1. Expand `inputs` against the base branch (at most 50 per check) and write each input, as the base
   has it, to a scratch directory both sides share, so both read the same bytes at the same path; a
   pull request that edits a fixture does not change what either side is fed.
2. In the worktree of the head, after the setup and before the claim cases and smoke checks, run
   each check on each input, then do the same in the worktree of the base.
3. Mask the worktree's path as `<worktree>`, apply the declared normalizers to both sides, and
   compare the exit code (or that a side timed out) with stdout or the files under `{out}`.
4. Report `runtime/behavior-changed` for each check and input whose outputs differ, with a compact
   diff: `decide` by default for `improve` and `dependency` changes, where behavior must not change,
   and `inform` for people and Build, which change behavior on purpose.

Normalizer patterns are refused in the config when they could backtrack catastrophically:
backreferences, lookarounds, and a repeated group that itself repeats or alternates (`(a+)+`,
`(a|b)*`). Plain `text` replacements need no such care. stderr is not compared; it is where noise
usually goes.

The report has a **Differential checks** section: a table with each check and input, same or
changed and how, the inputs that matched no file, and a diff excerpt (base `-`, head `+`) for each
change. A failing setup or an opted-out machine skips the checks with that reason.

Not yet: selecting the checks by origin ([selection](selection.md) runs them for Improve
refactorings and dependency majors; today they run on every change when declared and the origin
only sets the effect), filing an unexplained difference as a Build idea, running them as Improve's
behavior guard before it opens a pull request, binary inputs and outputs (compared as UTF-8 text),
and recorded requests or generated inputs.

## Environment

Runtime methods need a way to start the application, recorded by `tolva init`. Repositories
without one get a conformance signal, and runtime methods are skipped with that reason in the
report rather than silently.
