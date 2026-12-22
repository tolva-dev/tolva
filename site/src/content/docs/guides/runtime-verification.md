---
title: Runtime verification
description: Run your application in Verify with claim cases, smoke checks, differential checks, and judged cases.
sidebar:
  order: 2
---

Runtime checks run your application and observe what it does. They catch wrong behavior that still
compiles, lints, and passes the tests someone happened to write. All of them are declared on the
default branch, and all of them run the pull request's code.

| Check        | Declared in                      | Runs for                                           | Finding                                            |
| ------------ | -------------------------------- | -------------------------------------------------- | -------------------------------------------------- |
| Claim cases  | `.tolva/features/<id>.cases.yml` | Every pull request                                 | `features/claim-broken`, `features/claim-progress` |
| Smoke checks | `verify.runtime.smoke`           | Dependency updates, Improve's unused-code removals | `runtime/smoke-failed`                             |
| Differential | `verify.runtime.differential`    | Improve refactorings, dependency majors            | `runtime/behavior-changed`                         |

## Where they run

- **In CI** (`stage:verify --ci`): always, in CI's sandbox.
- **On your machine**: only with `runtime.local: true` in the owner config; otherwise they are
  reported as skipped. Leave it off on a machine that verifies pull requests from strangers.
- **In the daemon's record loop**: on merged default-branch commits only, when the default branch
  sets `record.runtime: true`. `runtime.record: false` in the owner config vetoes it.

Every command gets a fresh worktree, a timeout, and the environment an agent gets: no forge
credentials and no variables named like tokens or secrets.

## Setup

`tolva init` writes the setup and smoke checks it can read from your files into `.tolva/config.yml`,
commented out. Uncomment what you have read:

```yaml
verify:
  runtime:
    setup: pnpm install --frozen-lockfile # once per worktree, ten-minute timeout
    timeoutSeconds: 60 # per command
```

`tolva init --investigate` asks an agent for more, and `tolva init --update` refreshes the
suggestion later ([set up a repository](../getting-started/init.md#options)).

## Claim cases

Executable cases for the claims of `goal` and `invariant` [features](../concepts/purpose-and-features.md),
next to the feature:

```yaml
# .tolva/features/order-cancel.cases.yml
- claim: Cancelling an unknown id exits non-zero and prints the API error.
  run: node bin/orders.js cancel nope # a shell command, run at the worktree root
  exit: 1 # expected exit code, 0 when left out
  stderr: not found # text the stream must contain; `stdout` likewise
  timeoutSeconds: 30
  record: [out/cancel.png] # files the command writes, kept with its recording
```

`claim` must be the exact text of one of the feature's claims. Verify runs each case on the head;
for `goal` features it also runs the base, so the report shows progress. A failing `invariant`
claim blocks.

`tolva feature:cases` drafts cases for claims that have none, and `tolva feature:cases --pr <n>`
derives them from a pull request's diff, for the features it touches. Both open a pull request:
since cases are read from the base branch, none runs before you merge it. The daemon's `cases` loop
runs `feature:cases --pr` on each new pull request head while claims have no case, with at most one
open proposal per feature.

With `features.propose: true` in `.tolva/config.yml`, `feature:cases --pr` also proposes claims for
behavior the change adds that no claim states, each with a case: as `goal` claims of an existing
goal feature, or a new feature file. They go into the same pull request, and since it changes
features, Verify asks you to decide on it; tolva never accepts them itself.

### Judged cases

When no exact text can say what the output must show, add `judge`:

```yaml
- claim: Cancelling an unknown id exits non-zero and prints the API error.
  run: node bin/orders.js cancel nope
  exit: 1
  judge: The error names the id it could not find.
```

The exact checks come first. When they hold, one `judge-case` agent call per case and side reads the
output and answers pass or fail, quoting the output its verdict rests on; a verdict quoting text that
is not in the output is discarded. A case not judged (no agent on the machine, CI, the budget spent,
an agent that declined) is an `error` and never blocks. One run makes at most
`verify.runtime.judgeCalls` calls (10 by default; `runtime.judgeCalls` in the owner config caps it),
and a byte-identical earlier judgment is reused without a call.

## Smoke checks

Commands that exercise an entry point, such as `--help` or a start and a health request:

```yaml
verify:
  runtime:
    smoke:
      - name: cli help
        run: node bin/cli.js --help
        expect: { exit: 0, stdout: Usage }
      - name: health
        run: node server.js & sleep 2; curl -fsS localhost:3000/health
        expect: { stdout: ok }
        timeoutSeconds: 30
```

A check failing on the head is run on the base too: it blocks when the base passed, and is only
information when the base fails as well. Processes a command leaves running, such as the server
above, are stopped when it exits.

## Differential checks

The same command on base and head for each input, with the outputs compared. The strongest evidence
that a refactoring kept behavior:

```yaml
verify:
  runtime:
    differential:
      - name: format
        run: node bin/fmt.js {input} # {input}: the input's path
        inputs: 'fixtures/*.md' # globs on the base branch, at most 50 inputs
        compare: stdout # exit code and stdout
        normalize:
          - { pattern: '\d+ms', replace: '<ms>' }
      - name: build
        run: node bin/build.js --out {out} # {out}: an empty directory
        compare: files # exit code and every file written to {out}
```

Both sides read the base's inputs, so a pull request that edits a fixture does not change what
either side is fed. stderr is not compared. Outputs that are not valid UTF-8 are compared as
bytes, by size, hash, and first differing offset; normalizers apply to text only. A difference is a
decision for `improve` and `dependency` changes, and information for people and Build. Improve also
runs the selected checks before it opens a pull request, and refuses a fix that changes an output.

With `verify.runtime.fileDifferences: true`, a difference you accept with `/tolva accept`, or one
that made Improve refuse a fix, is filed as a Build idea with the input, both outputs, and the diff.

## Choosing which changes run them

Claim cases run on every change. Smoke and differential checks run by default only for changes that
must not alter behavior:

| Check        | Improve changes                                              | Dependency updates |
| ------------ | ------------------------------------------------------------ | ------------------ |
| Smoke        | `unused` rules                                               | Every update       |
| Differential | Refactorings: `complexity`, `duplicates`, `metrics`, `bench` | Majors only        |

To run a check for every change of some origins, give the origins with the checks:

```yaml
verify:
  runtime:
    smoke:
      origins: [dependency, human]
      checks:
        - { name: cli help, run: node bin/cli.js --help }
```

An unselected check is listed in the report as skipped, with how to opt in.

## In the report

The Verify report has a **Claim cases**, **Smoke checks**, and **Differential checks** section,
each with the result per side and the command to rerun it. A failing setup skips the checks with
its reason, unless it fails only on the head, which means the change broke it.

Each section ends with where its recordings are: every run's stdout and stderr (the last 64 KiB,
with secret-like environment values masked) and the files a case or smoke check lists under
`record`, kept on the machine that verified under `$TOLVA_RECORDINGS` (else `recordings/` next to
the run log) and removed by the daemon after `runLog.retentionDays`. In CI, set `TOLVA_RECORDINGS`
and upload that directory to keep them as artifacts.
