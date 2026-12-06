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

## Claim cases

The first runtime method `stage:verify` runs: executable cases for the claims of `goal` and
`invariant` [features](../../model/features.md), kept next to the feature as
`.tolva/features/<id>.cases.yml`:

```yaml
- claim: Cancelling an unknown id exits non-zero and prints the API error.
  run: node bin/orders.js cancel nope # a shell command, run at the worktree root
  exit: 1 # expected exit code, 0 when left out
  stderr: not found # text the stream must contain; `stdout` likewise
  judge: The error names the id it could not find. # judged by an agent, see below
  timeoutSeconds: 30 # per case; `verify.runtime.timeoutSeconds` (60) otherwise
  record: [out/cancel.png] # files the command writes, kept with its recording (below)
```

`claim` is the exact text of a claim of that feature; a case naming none is listed in the report
and not run. `.tolva/config.yml` may give a setup command, run once in each worktree before its
cases (with a ten-minute timeout), such as installing dependencies:

```yaml
verify:
  runtime:
    setup: pnpm install --frozen-lockfile
    timeoutSeconds: 60
    judgeCalls: 10 # judge-case calls per run, see judged cases
```

1. Read the features and their cases from the base branch.
2. Check out the head in a temporary worktree, run the setup, then each case one after another.
3. For `goal` features, do the same on the base, so progress is a change between the two.
4. Report `features/claim-broken` for each failing `invariant` claim (`block` by default) and
   `features/claim-progress` for each `goal` claim the change made pass or fail (`inform`).

A setup that fails skips the cases with that reason, as does an opted-out machine (below). The
report has a **Claim cases** section with every case's result on head and base.

Each claim's result on each side is recorded as a `claim/result` event on the pull request head, each
smoke check's as a `smoke/result`, and each differential check's per input as a
`differential/result` ([run log](../../structure/run-log.md#kinds)); a failed setup records `error`
for what it kept from running, and an opted-out machine or an unselected method records nothing.
`quality:record --runtime` runs the same cases on each recorded default-branch commit and records
them on the repository, which is what `operate:features` and the web UI show per claim.

### Recordings

The result events say what happened; a recording keeps what a person would want to look at. Each
run of a claim case, smoke check, or differential check (per input) on each side that `stage:verify`
runs is kept under tolva's recordings directory, `$TOLVA_RECORDINGS`, else `recordings/` next to the
[run log](../../structure/run-log.md#storage) in the XDG state directory:

```
<owner>/<name>/pull-<n>/<head, 12 characters>/<method>-<name slug>-<digest>/<side>/
  stdout.txt (or stdout.bin)   stderr.txt   run.json   files/   out/
```

- **Bounded.** Each stream keeps its last 64 KiB, with a first line saying how much was cut. A case
  or smoke check may declare up to five files under `record`, paths relative to the worktree root
  such as a screenshot its command wrote; each is copied when it is a regular file of at most 5 MiB
  whose real path is inside the worktree. A link pointing elsewhere, a missing file, or a larger one
  is listed in `run.json` with why and not copied. `run.json` holds the command, the exit code, and
  whether it timed out.
- **Bytes stay bytes.** stdout that is not valid UTF-8 is kept as `stdout.bin`, and what a
  differential check wrote to `{out}` is kept under `out/` at the same paths: text capped like a
  stream, bytes as they are (secret values masked) up to 5 MiB (a larger output is listed in `run.json` and not kept).
- **Redacted.** Before a stream is written, the values (eight characters or more) of the verifying
  machine's environment variables named like a token, secret, key, or password are masked, the rule
  [recorded arguments](../../structure/run-log.md#retention-and-privacy) follow; commands never get
  those variables, but may still print one they found. Directories are `0700` and files `0600`, like
  the run log.
- **Local, and kept as long as the run log's typed details.** Recordings never leave the machine:
  the report names them, it does not attach them. A verification's recordings are removed
  once nothing was written to them for `storage.recordings.maxAgeDays` (default
  `runLog.retentionDays`, 90), and the oldest first past `storage.recordings.maxSizeMb` (4096), by
  the daemon's hourly storage prune and `operate:prune` ([storage](../../structure/scheduler.md#storage)). Under `--ci` they go to the runner's state directory; a workflow
  that wants them as CI artifacts sets `TOLVA_RECORDINGS` and uploads that directory.
- **Linked.** Each `claim/result`, `smoke/result`, and `differential/result` lists the recordings
  of its runs (`recordings`, paths relative to the recordings directory), and each runtime section
  of the [report](report.md) ends with the verification's directory and the run paths under it, at
  most 20. The paths are slugs and digests, so no output text reaches the comment.

A recording that cannot be written is lost, never the result. `quality:record --runtime` keeps none.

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
- **Merged code, by the repository's opt-in.** The daemon's record loop runs the cases and smoke
  checks of the default-branch commit it records (`quality:record --runtime`) only when the
  default branch's config sets `record.runtime: true`, so a pull request cannot turn it on for
  itself, and the owner config's `runtime.record: false` vetoes it on that machine: the owner's trust
  outranks the repository's. Only merged code runs, so `runtime.local` is not needed.

[Smoke checks](#smoke-run) and [differential checks](#differential-testing) run by the same runner
under the same rules.

### Judged cases

`judge` states what the output must show when no exact text can, such as an error message that
names the input or a listing in a sensible order. The exact checks come first: a case whose exit code
or expected text misses fails without asking anyone. When they hold, one `judge-case`
[agent task](../../interfaces/agent-contract.md) per case and side gets the claim, the command, the
expectation, the exit code, and the last 20,000 characters of stdout and stderr, and answers `pass` or
`fail` with a one-line reason and `evidence`, the text of the output its verdict rests on (null when
something missing is the point).

The evidence rule holds because the case is the reproduction: its command is declared on the base
branch, so anyone can rerun it, and its output is what the agent read. A `fail` counts as any
failing case does, `block` for an `invariant` claim, and its finding is marked as a model's
(`source: model`) with the cases file as evidence. Code refuses a verdict it cannot tie to the
output: a `fail` quoting text that is not in stdout or stderr (whitespace aside) leaves the case not
judged. Not judged is `error` on that side, with why, and never blocks or counts as progress: so is a
runner failure, a `blocked` or `declined` reply, the day's budget spent, no agent on the machine, and
`--ci`, where agents do not run ([principles](../../README.md#principles)). `quality:record
--runtime` has no agent either, so its judged cases record `error`. Each call is recorded as
`agent/task` and `agent/report` events on the pull request head (stage `verify`), and the report
marks each judged result with the agent that judged it.

Calls are bounded per run as well as per day. One `stage:verify` run makes at most
`verify.runtime.judgeCalls` `judge-case` calls (10 by default), read from the base branch like the
rest of the policy; the owner config's `runtime.judgeCalls` caps it on that machine, and the lower
of the two holds. A case beyond the cap is not judged (`error`, "the run already made its 10
judge-case calls"). Before calling, the judge looks up the pull request's earlier calls in the
[run log](../../structure/run-log.md): an `agent/task` of kind `judge-case` whose instructions and
attachments have the same digests and sizes, so the case, its exit code, and the output the agent
reads are byte-identical, with an `agent/report` that `ran`. Its verdict is reused, judged against
this output by the same evidence rule, without a call, an event, or a slot of the cap: the base side
across heads, a base and head that print the same, or a rerun of the same head. Reuse reads the run
log only under the daemon; a plain run sees the calls it made itself.

### Drafted cases

`feature:cases` ([feature commands](../../interfaces/cli/feature.md#featurecases)) drafts cases for
the claims of `goal` and `invariant` features that no case names yet, with one `draft-claim-cases`
[agent task](../../interfaces/agent-contract.md) in a worktree of the default branch. That covers a
feature without a cases file and the acceptance claims a Build spec adds to one that has it. Code
keeps a drafted case only when its claim is one of those uncovered claims, copied exactly, and its
command is one plain shell line that stays off the network: no line breaks or here-documents, no
URLs, sockets, network clients, remote git commands, or `sudo`. The kept cases go into a pull
request, appended after the cases already in the file (a file that is not a plain YAML list is
rewritten as one; one that does not parse is left alone and its feature skipped); its merge is the
owner's approval, and since the cases are read from the base branch, none of them runs before it.
Each dropped case is listed in the pull request with why.

`feature:cases --pr <n>` derives them from a change: the agent works in a worktree of the pull
request's head, with its diff against the merge base attached (the first 40,000 characters), and
prefers cases that exercise what the change does. The features and their claims still come from the
default branch, and the cases are proposed to it the same way, so a case derived from a head never
runs as policy until the owner merges it; a `goal` case then shows the change's progress (failing on
the base, passing on the head). Cases are kept as files rather than per head in the run log: a
person reruns any of them from the cases file, and every later head reuses them through the base
branch. A claim with a case is never drafted again.

With `--pr`, only the features the change touches are drafted: a feature's id (or its snake case
form) appears as a whole word in a changed file's path, such as the feature file or a source file
named after it, or in the pull request's title, body, or branch, as a Build implementation names
the features of its claims. A change that touches none calls no model. Each pull request's cases are
proposed from their own branch, `tolva/claim-cases-pr-<n>`, and those of the default branch from
`tolva/claim-cases`; nothing is drafted for a branch while its pull request is open. Each
proposal's `pull-open` write names the features it adds cases to (the writer also marks the body
with one `<!-- tolva:claim-cases <feature> -->` line per feature, for people), and a later draft
leaves those features to it while it is open, so a feature has at most one open proposal. Only a
proposal tolva opened itself counts: an open pull request from a branch of this repository whose
number an applied `pull-open` write of `feature:cases` in the run log recorded, with the features
that write named (one recorded without them covers every feature). A branch named like a proposal,
a fork, or a body carrying the markers suppresses nothing; a proposal opened from another machine's
run log is not seen, which at worst proposes a feature twice. The calls count against the `cases` work's daily budget (`agents.budget.daily.kinds.cases`).

### Proposed claims

A change can add behavior no claim states, which no drafted case covers. When the default branch's
config sets `features.propose: true`, `feature:cases --pr <n>` also asks the same
`draft-claim-cases` call for it: every feature on the default branch (id, status, title, claims) is
attached, and the agent may return up to ten claims in `proposed`, each with a case and either the
id of an existing `goal` feature or a new id with a title. The call is made even when the change
touches no uncovered claim; it is not made for tolva's own branches (`tolva/*`), whose features
are already the owner's (Build) or whose behavior must not change (Improve).

Code keeps a proposed claim only when its feature is `goal` or new (never `invariant`, where it
would be enforced the moment it merged, nor `proposed` or `retired`), no open proposal covers the
feature, the claim is one line of up to 300 characters the feature does not already have, and its
command passes the rule above. Kept claims go into the same claim cases pull request, as `goal`
claims: a new feature file (`status: goal`, the agent's title when it is one line of up to 80
characters) or the claims appended to the goal feature's file, and their cases appended to its cases
file. Each dropped claim is listed with why, shaped as model text. The pull request is then titled
`feat(features): propose goal claims with cases`, its body says the claims are proposals, and its
`pull-open` write names those features too, so later drafts leave them to it.

They are never accepted by tolva. Claim cases branches in the repository itself have origin `build` (a fork's branch named so is a
person's), like tolva's other
feature branches ([features](../../model/features.md#lifecycle)), so a feature added or edited there is `features/change-needs-owner`
(`decide`): the owner reads the claims and their commands and merges, edits, or closes. Merged, the
claims are goals like any other: Verify reports their progress, and `feature:promote` moves them on.

The daemon's `cases` loop ([scheduler](../../structure/scheduler.md#work-item)) runs
`feature:cases --pr <n>` once per head of each open pull request while the default branch has
uncovered claims, never for a claim cases proposal itself. It widens no trust: it is the same
command a person would run, its agent reads the head in a worktree as Verify's model methods read
any pull request, and none of its cases runs before the owner merges the proposal. A head is not
checked again when the default branch gains claims later; its next push is.

### Selection by origin

Claim cases run on every change. Smoke and differential checks run for the origins
[selection](selection.md) picks them for, by default `improve` and `dependency`, the changes that
must not alter behavior; people and Build change behavior on purpose and leave them out unless the
method lists them. The defaults narrow both origins further, by the Improve rule the branch
(`tolva/improve/<rule>`) names and by the semver jump of a dependency update:

| Method       | Improve changes                                                        | Dependency updates |
| ------------ | ---------------------------------------------------------------------- | ------------------ |
| Smoke        | `unused` rules, such as `tolva/improve/unused-file`                    | every update       |
| Differential | refactorings: `complexity`, `duplicates`, `metrics`, and `bench` rules | majors only        |

Refactorings (and `bench` fixes, which make code faster) restructure code that must keep behaving the same, which is what comparing the base's
and the head's outputs shows; other Improve rules delete code (`unused`), fix configuration or
workflows, or change behavior on purpose (security findings, vulnerable versions), and are left to
smoke checks and review. A dependency update's jump is the largest among the updates the
[dependency update readers](../../interfaces/providers.md#ecosystem) find in the diff, the same
readers `stage:review`'s dependency review uses, else the one the pull request title names
(`from 1.2.3 to 2.0.0`). A change of the first version number is major, and below 1.0 so is a
change of the second, where semver promises nothing; an update whose jump cannot be read is not
major. A method's config is its list of checks, or an object giving the origins too, which run for
every change of theirs, with no narrowing:

```yaml
verify:
  runtime:
    smoke: # the list alone: unused-code removals by Improve, and dependency updates
      - { name: cli help, run: node bin/cli.js --help }
    differential:
      origins: [improve, dependency, human] # every change of these origins
      checks:
        - { name: format, run: node bin/fmt.js {input}, inputs: 'fixtures/*.md', compare: stdout }
```

An unselected method is listed in the report as skipped, with what it runs for and how to opt in: a
minor update reads "differential checks run for improve (complexity, duplicates, metrics, bench rules) and
dependency (major updates) changes; add `dependency` to `verify.runtime.differential.origins` to
run them for every dependency change". `quality:record --runtime` has no origin and runs every
smoke check.

### Setup failing on the head only

When the head's setup fails and smoke or differential checks were to run, the base's setup runs in
its own worktree. If it passes there, the change broke the setup: every smoke check fails on the head
with the setup's reason (`runtime/smoke-failed`, `block`), and every differential run is changed by it
(`runtime/behavior-changed`), instead of the checks being skipped. Claim cases are still skipped, and
recorded as `error`. A setup failing on both sides skips everything with that reason.

## Smoke run

Smoke checks are declared in the base branch's `.tolva/config.yml`, each a command exercising an
entry point of the app or CLI, such as its `--help` or a start followed by a request to a health
endpoint:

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

Smoke checks run for [selected changes](#selection-by-origin) only: by default dependency updates
and the Improve changes removing unused code.

### Suggested setup

`repo:init` writes the setup and smoke checks it can read from the repository's files into
`.tolva/config.yml`, commented out with why: enabling them runs the repository's own code on the
machine or CI that verifies, so the owner uncomments what they have read. Each ecosystem declares
its [runtime hints](../../interfaces/providers.md#ecosystem); nothing is run to find them.

| Source                             | Suggestion                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| A package manager's lockfile       | `setup`: an install with the packages' scripts off (`npm ci --ignore-scripts`) |
| `bin` entries in `package.json`    | A smoke check per entry, up to five: `node <path> --help`                      |
| `start` script with a health probe | Start, then probe: only when a Dockerfile `HEALTHCHECK` probes a localhost URL |

Without a detected setup or smoke check, the block carries a commented placeholder for each.

### Investigated setup

`repo:init --investigate` asks one `investigate-setup` [agent task](../../interfaces/agent-contract.md),
in a worktree of the default branch, for what the files do not declare: the suggestion above is
attached, and the agent reads the code, README, and CI for a setup command and up to five smoke
checks, each with a short text stdout must contain. It runs nothing. Code keeps a command only under
the rule [drafted cases](#drafted-cases) follow (one plain shell line that stays off the network),
and a name or expected text only when it is one line of up to 80 characters. The files' setup wins
over the agent's; its smoke checks are added after the files' ones, skipping a command already
there. They go into the same commented-out block, with a line naming what came from the agent, and
the pull request lists them and each dropped command with why. A runner failure, or an agent that
reports itself `blocked` or `declined`, leaves the files' suggestion alone and prints why; the call
is recorded as `agent/task` and `agent/report` events like the [draft](../../interfaces/cli/repo.md#repoinit-alias-init).

### Updated setup

`repo:init --update` refreshes the suggestion of a repository set up already, as a pull request from
`tolva/init-update` through the writer. It reads `.tolva/config.yml` from the default branch,
computes the suggestion again (with `--investigate`, the agent's too), and merges it into the
commented-out block, which it finds by its first line and which runs to the next blank line:

- What the owner uncommented anywhere in the config stays as it is, and a setup or smoke command it
  enables is not suggested again; uncommented lines inside the block keep their place after it.
- The block's comment lines are tolva's: they are rewritten from what they suggested before plus
  the new setup (only when neither side has one) and the smoke checks whose command is new.
- A config without the block gets one appended; a config that does not parse is left alone.

Only new entries make a change: when nothing is new, nothing is proposed. A repository without
`.tolva/config.yml` is refused (run `repo:init` first). The other files `repo:init` writes are not
refreshed yet.

## Behavior verification

1. Derive cases from the diff, plus the acceptance criteria for Build changes.
2. Start the application the way `.tolva/config.yml` describes.
3. Run each case and record commands, inputs, outputs, and screenshots where relevant
   ([recordings](#recordings)).
4. Judge each case pass or fail against its expected result.

Steps 2 and 3 are scripts; an agent writes the cases and judges results that are not exact matches.
People write the cases, or merge the ones `feature:cases` [drafts](#drafted-cases) from the
claims, including the acceptance claims of Build changes and, with `--pr`, from a change's diff,
along with [proposed claims](#proposed-claims) for behavior none states; the cases are files a
person reruns and every later head reuses once merged. The judgment is exact
([claim cases](#claim-cases)), or an agent's for a case's `judge` expectation under the evidence
rule ([judged cases](#judged-cases)).

## Differential testing

The strongest evidence for behavior-preserving changes: run base and head on the same inputs
(CLI invocations and fixture files; recorded requests and generated inputs are not built yet,
[#389](https://github.com/tolva-dev/tolva/issues/389)) and compare outputs after
normalizing noise such as timestamps and ordering. Any unexplained difference fails an Improve
change and, when the owner asks, is filed as a Build idea.

Differential checks are declared in the base branch's `.tolva/config.yml`, each a command run on
base and head for every input:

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
   compare the exit code (or that a side timed out) with stdout or the files under `{out}`. An
   output that is not valid UTF-8 on either side is compared as bytes, unmasked and unnormalized:
   its diff names the first differing offset and each side's size and SHA-256.
4. Report `runtime/behavior-changed` for each check and input whose outputs differ, with a compact
   diff: `decide` by default for `improve` and `dependency` changes, where behavior must not change,
   and `inform` for people and Build, which change behavior on purpose.

Normalizer patterns are refused in the config when they could backtrack catastrophically:
backreferences, lookarounds, and a repeated group that itself repeats or alternates (`(a+)+`,
`(a|b)*`). Plain `text` replacements need no such care. stderr is not compared; it is where noise
usually goes.

The report has a **Differential checks** section: a table with each check and input, same or
changed and how, the inputs that matched no file, and a diff excerpt (base `-`, head `+`) for each
change. A failing setup or an opted-out machine skips the checks with that reason, unless the setup
fails on the [head only](#setup-failing-on-the-head-only). Each run is recorded as a
`differential/result`: `same`, `changed` with the summary as its reason, or `error`.

Differential checks run for [selected changes](#selection-by-origin) only: by default Improve
refactorings and dependency majors. Inputs are copied byte for byte, so binary fixtures work;
normalizers apply to text outputs only.

### Unexplained differences

With `verify.runtime.fileDifferences: true` on the base branch (off by default), a difference no one
explained is filed as a Build idea (`tolva:idea`) through the writer:

- on a pull request, each `changed` run whose `runtime/behavior-changed` finding a person accepted
  with `/tolva accept`, the decision to merge it anyway, filed by `stage:verify` on that head;
- in [Improve's behavior guard](#improves-behavior-guard), each `changed` run of a refused fix.

The idea names the check, the command, and the input, then gives both outputs (how each side ended
and what it printed or wrote, capped at 2000 characters, bytes described rather than shown) and the
diff, each in a fenced block as data. Its fingerprint covers the check, the input, and the diff, so
the same difference keeps one open idea however often it is seen; one run opens at most three.

### Improve's behavior guard

`stage:improve` runs the same checks before it opens a pull request: after the fix is committed, the
differential checks selected for the fix's rule (by default a refactoring) run on the base branch
and that commit, with the base's inputs, setup, and normalizers, under the same [trust](#trust)
rules. Any changed run refuses the fix (`refused`, naming each check, input, and summary) and
nothing is pushed; each difference is filed as an idea when [asked](#unexplained-differences). Otherwise the pull request
body says how many runs matched the base, or why the checks were skipped, such as a rule that is not
a refactoring or a machine without `runtime.local: true`; Verify runs them again either way.

## Environment

Runtime methods need a way to start the application, which `tolva init` suggests from the
repository's files ([suggested setup](#suggested-setup)), and with `--investigate` from an agent's
reading of the code ([investigated setup](#investigated-setup)), for the owner to enable, and
refreshes with `init --update` ([updated setup](#updated-setup)).
