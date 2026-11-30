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

| Method                     | Status                                                               |
| -------------------------- | -------------------------------------------------------------------- |
| Behavior verification      | First slice: [claim cases](#claim-cases) declared on the base branch |
| Differential testing       | Not yet ([#263](https://github.com/tolva-dev/tolva/issues/263))      |
| Existing end-to-end suites | Through CI, as `ci/failed` findings                                  |
| Visual comparison          | Not yet ([#264](https://github.com/tolva-dev/tolva/issues/264))      |
| Smoke run                  | Not yet ([#265](https://github.com/tolva-dev/tolva/issues/265))      |
| App setup, agent cases     | Not yet ([#266](https://github.com/tolva-dev/tolva/issues/266))      |
| Generated properties       | Not yet                                                              |
| Preview deploy             | Not yet                                                              |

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

### Trust

Running a case runs the pull request's code; that is the point of a runtime method. tolva bounds
what it runs and with what:

- **Commands come from the base branch.** The cases, their claims, and `verify.runtime` are read from
  the base branch like the rest of the [policy](../../structure/reconcile.md#snapshot); a pull
  request that adds or edits a case changes what runs only after it is merged. The code those
  commands execute is the head's.
- **The agent environment.** Commands get the environment an agent gets: no forge credentials, no
  variables named like tokens or secrets, and a PATH without entries inside the repository.
- **A fresh worktree and a timeout** per command, removed afterwards.
- **The owner opts in per machine.** Under `stage:verify --ci` the cases run in CI's sandbox. Run
  locally, they need `runtime.local: true` in the owner config; otherwise they are reported as
  skipped. A machine that verifies pull requests from strangers should leave it off or run in a
  sandbox.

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

## Environment

Runtime methods need a way to start the application, recorded by `tolva init`. Repositories
without one get a conformance signal, and runtime methods are skipped with that reason in the
report rather than silently.
