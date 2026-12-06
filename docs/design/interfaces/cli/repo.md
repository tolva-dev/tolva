# `repo` commands

Commands about the repository as a whole.

## `repo:init` (alias `init`)

Scope `forge`. Sets a repository up once and opens the result as a pull request; it never pushes
to the default branch. `repo:init --update` re-runs it and proposes changes when the repository has
drifted.

```
tolva init [--draft] [--investigate] [--update] [--dry-run]
```

| Step             | Kind          | Result                                                                      |
| ---------------- | ------------- | --------------------------------------------------------------------------- |
| Detect facts     | Deterministic | Languages, package managers, test runners, existing CI, release setup       |
| Investigate      | Agent         | How to start the app, critical paths, how coverage can be measured          |
| Configure        | Deterministic | `.tolva/config.yml`: enabled modules, indicator overrides, commands, policy |
| Suggest runtime  | Deterministic | Commented-out `verify.runtime` setup and smoke checks read from files       |
| Draft purpose    | Agent         | `.tolva/purpose.md` for the owner to correct                                |
| Draft features   | Agent         | `.tolva/features/`, marked `invariant` only where claims already pass       |
| Record knowledge | Both          | `.tolva/knowledge.md`: architecture notes and conventions for agents        |
| Labels           | Deterministic | Create the labels tolva uses                                                |
| CI               | Deterministic | Add the reusable workflows, or map existing jobs to the CI contract         |
| Baseline         | Deterministic | Run `quality:check`, record initial values as high-water marks              |

The workflow `init` writes runs on pull requests and on pushes to the default branch, as three jobs
([CI templates](../ci-contract.md#ci-templates-and-actions)): `measure` runs the repository-side
producers' steps and `tolva measure`, uploading the bundle; `verify` (pull requests) and `record`
(the default branch) read it. When the repository matches the CI steps of an ecosystem
(JavaScript/TypeScript with vitest, Python with pytest, Go, Rust, .NET), the measure job installs,
tests with JUnit and coverage, writes an SBOM, and passes the reports to the measure action (pnpm,
Cargo, Python, Go, and Bundler projects get a license listing step, `pnpm licenses list --json`,
`cargo metadata`, `pip inspect`, the license files of the modules `go mod download` fetched, or the
specifications in Bundler's cached gems, instead of syft); otherwise the measure job runs `tolva
measure` alone, with a pointer to the producer table. Every action is pinned to a commit SHA,
resolved from its latest release (tolva's three actions to one release of `tolva-dev/tolva`), so
the new workflow passes tolva's own `actions/unpinned-action`; a recipe whose actions cannot be
pinned is left out of the measure job.

The runtime suggestion is never enabled: running it executes the repository's own code, so the
config explains that and leaves it commented out for the owner to read and uncomment
([suggested setup](../../stages/verify/runtime.md#suggested-setup)).

`repo:init --investigate` asks one `investigate-setup` [agent task](../agent-contract.md) for the
setup and smoke checks the files do not declare and adds the ones that pass the drafted-case command
rule to the commented-out suggestion, listing what it added and dropped
([investigated setup](../../stages/verify/runtime.md#investigated-setup)).

`.tolva/knowledge.md` is what agents read of the repository with every task (the repository
layer of the [prompt](../../structure/llm.md)), so `init` proposes it like the other files. tolva
writes only between its markers, `<!-- tolva:knowledge:begin <section> -->` and
`<!-- tolva:knowledge:end <section> -->`, each on a line of its own:

| Section | Written from                                                                                                                     |
| ------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `facts` | Deterministic facts: languages, package managers, test runners, CI, the suggested setup and smoke commands, and the layout       |
| `draft` | With `--draft`, the `draft-model` report's `knowledge`: an architecture overview and up to ten conventions, shaped as agent text |

The commands include what `--investigate` found, marked as found by an agent. Without a draft the
file has placeholder Architecture and Conventions headings outside the markers, and a Notes heading
always: those are the owner's. Agent text is data: it is shaped like any model text going out
(comments removed, so no marker can be forged, and clipped), and every list is capped, so the
largest file tolva writes stays under 16,000 characters, below the 20,000 agents read.

`repo:init --update` refreshes the recorded setup of a repository set up already, as a pull request
from `tolva/init-update`. The runtime suggestion is computed again (with `--investigate`, the
agent's too) and its new entries are merged into the commented-out `verify.runtime` block of
`.tolva/config.yml`, never touching a line the owner uncommented nor suggesting what it enables
([updated setup](../../stages/verify/runtime.md#updated-setup)). `.tolva/knowledge.md` gets the
`facts` section rewritten between its markers, and the `draft` section too with `--draft`; text
outside the markers stays byte for byte, a section whose markers the owner removed is not added
back, and markers that do not pair up leave the file alone. A repository without the file gets it.
The files tolva writes whole, `.tolva/purpose.md` and the CI workflow, end with a
`tolva:generated <digest>` comment line naming the digest of the rest; `--update` rewrites such a
file (and stamps it again) only while the digest still matches, so a file the owner edited, one
written before stamps, and one they removed are left alone. The workflow is rendered and pinned
again; the purpose is rewritten only with `--draft`, from the drafted one, so a drafted purpose is
never replaced by the template. Nothing new proposes nothing; the features are not refreshed. `result` adds `update`:
the names added, or why the config could not be read, `knowledge` (`created`, `refreshed` with
the sections, `unchanged`, or `unreadable` with the reason), and `generated`: per whole file
`refreshed`, `unchanged`, `edited`, or `missing`.

`repo:init --draft` drafts the purpose, the features, and the knowledge with one `draft-model`
[agent task](../agent-contract.md). A runner failure, or an agent that reports itself `blocked` or
`declined`, falls back to the templates and prints why (the summary and blockers); a `partial`
draft is used for what in it is valid. The report is recorded as an `agent/report` event.

`init` also says who tolva will act as on the repository, from the credential the forge resolves
([identity](#identity)), and explains it in the output and in a section of the pull request:

| Identity                      | What `init` writes and says                                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App installed                 | The workflow mints a token of the app from repository secrets (the CI's `app` variant), so `tolva/verify` and the report come from the app; the secrets to add are listed |
| App configured, not installed | A warning with the forge's installation URL; the workflow posts with the CI's own token                                                                                   |
| User token                    | Nothing identity-specific; the workflow posts with the CI's own token                                                                                                     |

`result`: facts, enabled modules with requirement status, drafted files, baseline summary, and
`identity` (`kind` `app`, `uninstalled-app`, or `user`, who acts, and the secrets or installation
URL). `effects`: branch, commits, pull request, labels.

## `repo:status` (alias `status`)

Scope `read`. Where the repository stands against its model.

```
tolva status
```

`result`:

- `purpose`: whether `.tolva/purpose.md` is written, and its parse issues;
- `features`: counts by status;
- `quality`: the recorded commit and time, and per aspect its weight and indicators with value,
  tolerance, and status;
- `aspects`: the [repository trade-off](../../stages/verify/tradeoff.md#repository-level) over the
  last 30 recorded commits: the net, its class and trend, each aspect's score and trend, and which
  aspect paid for which, as [`quality:tradeoff`](quality.md#qualitytradeoff) gives them without
  the points and movers. The text shows it once two commits are recorded.

Indicator values come from the history store; `repo:status` does not run checks.

## `repo:doctor`

Scope `read`. Diagnoses what tolva needs: the Node.js version (`node`), `git`, the configuration
(`config`, including deprecated owner config sections), `recipes`, `purpose`, the fix tools
(`fix-tool`), the modules' local tools (`tool`), release-date lookups (`registries`), disk use
(`storage`), and who tolva acts as (`identity`). Each check is
`ok`, `warning`, or `problem` with a `detail` and, when not `ok`, the `fix`.

```
tolva repo:doctor
```

`result`: `checks` and the `identity`. Exit code 1 when any check is a `problem`, else 0.

A `recipes` check warns about each `recipes.<workType>` entry, in the repository or the owner
config, that names a work type no plugin registers, and each task kind under its `agents` or
`attempts` that no plugin registers; the entry is ignored by the work it was meant for
([recipe configuration](../../work/configuration.md)).

A `fix-tool` check names the tool of each package manager in the repository whose ecosystem
declares fix commands (`pnpm`, `cargo`); a missing one is a warning, since its fixes are skipped.

A `tool` check names each local tool the applicable modules require (`requires.tools`) at its
pinned version, and whether it can run here: installed at that version, or fetchable when the
owner set `tools.fetch`. A missing one is a warning naming the modules that are skipped. A tool
only some providers of a module need, such as gitleaks for `secrets`, is marked optional: the
module runs its other providers without it (`optional: secrets runs without it`). When none of
a module's providers can run with the tools installed, the module is skipped and the check names
the tool set each provider needs
(`complexity is skipped: it needs one of tolva-metrics 0.14.0, lizard 1.26.1`). Modules apply
by the repository's facts, so shellcheck is named only where there are shell scripts.

A `storage` check lists each store's disk use against its size limit (`tools`, `releases`,
`recordings`, `clones`, `runLog`, `temp`) and what the last prune removed, from the run log when it
exists; a store over its limit is a warning whose fix is `operate:prune`
([storage](../../structure/scheduler.md#storage)).

The `identity` check names who tolva acts as on the origin repository: the GitHub App's slug and
its installation, or the source of the user token. An app that is configured but not installed on
the repository is a problem; tolva then falls back to the user token. An installed app that lacks
a permission tolva needs is a problem too, naming the permissions to grant. No credentials at all is a
warning that does not fail doctor. `result.identity` carries the same identity, never the
credential.

### Identity

tolva acts on GitHub as one of two identities, resolved per repository:

| Identity              | Configured by                                                                                | Acts as                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| User token (default)  | `GH_TOKEN`, then `GITHUB_TOKEN`, then `gh auth token`                                        | The token's user; commits tolva makes are authored by `tolva`                         |
| GitHub App (when set) | `forges.github.app` in the owner config, or `TOLVA_APP_ID` with `TOLVA_APP_PRIVATE_KEY_PATH` | The app; comments and statuses show as the app, commits are authored by `<slug>[bot]` |

```yaml
# ~/.config/tolva/config.yml
forges:
  github:
    app:
      id: 123456
      privateKeyPath: ~/.config/tolva/app.pem
```

A top-level `github:` section, the form before `forges:`, is still read when `forges.github` is
absent; it is deprecated, and `repo:doctor` warns until it moves (`operate:app` moves it).

For the app, tolva signs a short-lived JWT with the private key, looks up the app's installation on
the repository, and mints an installation token, which it reuses until shortly before it expires.
The bot author is `<slug>[bot]` with the email `<bot user id>+<slug>[bot]@users.noreply.github.com`.
Environment variables override the owner config. tolva never puts the private key or a token in a
prompt ([llm.md](../../structure/llm.md)). [`operate:app`](operate.md#operateapp) creates the app,
and the [app guide](https://tolva-dev.github.io/tolva/getting-started/identity/) covers the setup end to end.

## `repo:modules`

Scope `read`. Lists available modules, whether each applies to the repository, whether it is
enabled, and the status of each requirement and provider.

```
tolva repo:modules
```

## `repo:ledger`

Scope `forge`. Keeps the [ledger](../../structure/issues.md#ledger) issues in step with the default branch:
it runs `quality:check` on a worktree of it and keeps one open `tolva:report` issue per rule whose
signals are all `fixable: none`, its body the list of current signals (location and message, the
first hundred). Issues are matched by the fingerprint `ledger/rule/<rule id>`, updated in place, and
closed once the rule has no signals; a rule that comes back gets a fresh issue. Issues of rules
whose module was skipped are left alone, and issues people opened under the label are never
touched. It opens at most one new issue per run and defers the rest to the next run.

Planned work is listed the same way, fingerprinted `ledger/plan/build/<idea>`: one issue per goal
idea whose recorded [Build plan](stage.md#stagebuild-idea-alias-build) has items with no planned
issue yet (the writer opens one new issue per run by default), listing those items; it closes once
every item has its issue.

```
tolva repo:ledger [--dry-run]
```

The ledger only reports, so `tolva:hold` does not stop it ([reconcile](../../structure/reconcile.md#hold)).

`result`: the default branch and, per issue, the fingerprint, the issue number, and `outcome`
`created`, `updated`, `unchanged`, `deferred`, or `closed`. `effects`: `open-issue`, `edit-issue`,
and `close-issue`; with `--dry-run` they are planned and nothing is written.

## `repo:decisions`

Scope `forge`. Asks the [decisions](../decisions.md) that have no pull request to hang on in
`tolva:decision` issues ([issues](../../structure/issues.md#decision)) and applies the answers people
give there.

```
tolva repo:decisions [--dry-run]
```

It runs `quality:check` on a worktree of the default branch, with the recorded history and the
purpose's weights, and asks one `breach` decision per indicator in breach that no rule can fix: every
signal is `fixable: none`, or marked `deterministic` by a rule without a fix, or `agent` by a rule
without a brief. Then every registered [asker](../providers.md#asker) asks its decisions of the same
default branch (its files, the check's indicators, and the history), after the breach decisions and
in load order; they go through the same plan, limits, and resolution. The `suppression` topic is
registered and planned the same way, but nothing asks it yet: `stage:learn` proposes its ignore
entries as a pull request, which is its own yes or no.

One issue per decision: its fingerprint is `decision/<topic>/<decision id>`, and a hidden
`<!-- tolva:decision version=… since=… asked=… topic=… resolved=… -->` marker records the version
asked (the indicator value for `breach`), when it was asked on that version, when the issue was
opened, the topic, and the option tolva applied; an open issue asked before `topic` was recorded
gains it on the next run. The body states the question, the facts behind it, each option as the
exact `/tolva <verb> [reason]` command with what it does, and the default with its deadline.

| Situation                                         | What the pass does                                                          |
| ------------------------------------------------- | --------------------------------------------------------------------------- |
| A new decision                                    | Opens an issue: at most one per day, none while one is open for the subject |
| Open, no valid answer                             | Keeps the body current                                                      |
| Open, the version moved                           | Rewrites the body for the new version; earlier answers stop counting        |
| Open, answered by a writer, or the default is due | Records `resolved`, comments what was decided, applies the effect           |
| Open, but no longer asked                         | Records `resolved=withdrawn`, comments, and closes it                       |
| Closed after an answer on the same version        | Leaves it: `settled`; a new version asks again                              |

Answers are read with the shared parser and resolution: only people with write access count, tolva's
own text never does, and answers written before the version was asked are ignored. `tolva decide <issue> <verb>`
([`stage:decide`](stage.md)) posts such an answer, since the fingerprint names the topic. The first valid
answer chooses, except a stopping option such as `reject`, which wins.

| Topic         | Option           | Effect today                                                                                                    |
| ------------- | ---------------- | --------------------------------------------------------------------------------------------------------------- |
| `breach`      | `hold`           | Real: labels the issue `tolva:hold` and leaves it open, which stops tolva's writes                              |
| `breach`      | `accept`, `wait` | Recorded: comment and close; not asked again until the value changes. `accept` does not raise the tolerance yet |
| `suppression` | `accept`         | Recorded only: no suppression is applied from a decision issue yet                                              |
| Plugin topics | any              | The asker's `apply` writes (comments, labels, issues) before the close, or recorded only without `apply`        |
| `suppression` | `reject`         | Recorded: comment and close; also the default after 14 days                                                     |

Like the ledger, it only asks and records, so `tolva:hold` does not stop it.

`result`: the default branch and, per decision, its id, topic, issue number, `outcome` (`created`,
`updated`, `unchanged`, `deferred`, `settled`, `closed`, or `held`), and the option applied with who
chose it (none for a default). `effects`: `open-issue`, `edit-issue`, `comment`, `label`, and
`close-issue`; with `--dry-run` they are planned and nothing is written.

## `repo:triage`

Scope `forge`. Applies the owners' answers on triaged ideas, then triages open `tolva:idea` issues
against the purpose ([intake](../../structure/issues.md#intake)).

```
tolva repo:triage [--dry-run]
```

First the answers. Every open idea that asks the `idea` [decision](../decisions.md) (a triage label,
not `tolva:discussing`) has its comments read and judged with the shared parser and resolution:
only people with write access count, tolva's own text never does, and an answer counts once written
after tolva's latest comment on the idea. The first valid answer chooses, except `drop`, which wins.
The run records the answers and the resolution in the run log and writes, through the writer, the
effect guarded by the labels read, then a comment naming who chose it and their reason:

| Answer    | Effect                                                                       |
| --------- | ---------------------------------------------------------------------------- |
| `discuss` | Adds `tolva:discussing` (and removes `tolva:parked`); the triage label stays |
| `park`    | Adds `tolva:parked`; the idea stays open and can still be answered           |
| `drop`    | Closes the idea                                                              |

An idea is untriaged while it carries none of the `tolva:triage:<class>` labels and is not
`tolva:discussing`; the label is the marker, so removing it asks for a fresh triage. Untriaged ideas
go oldest first (reordered by a recorded `rank` result when `scheduler.rank.triage` is on), at most
`triage.perRun` (default five) per run; the rest are `deferred`.

```yaml
# .tolva/config.yml on the default branch
triage:
  perRun: 2 # untriaged ideas one run asks the model about
```

Code assembles each `triage-idea` call's context from the default branch: `.tolva/purpose.md`, one
line per feature that is not retired, the titles of the other open ideas, and the idea's title and
body (the first 8,000 characters), all attached as data. The call runs under the `triage` work's
budget (`agents.budget.kinds.triage-idea` per call, `agents.budget.daily.kinds.triage` per day); once
the day's budget is spent the remaining ideas are `deferred`.

A usable result becomes two writes through the writer, guarded by the labels read: a comment with
the `<!-- tolva:triage -->` marker (updated in place on a later triage) stating the class, the
rendered rationale, the reproduction for a bug, and the `idea` decision's answers, then the
`tolva:triage:<class>` label. Nothing else happens: triage never starts implementation, and the
owner moves an idea on with `/tolva discuss`, `/tolva park`, or `/tolva drop` ([decisions](../decisions.md)).
A runner failure is `failed`; a blocked or declined report, or a `duplicate` whose `duplicateOf` is
not another open idea, is `skipped`; both leave the idea untriaged. The report's intents are
screened and, since `triage-idea` allows none, recorded as dropped.

`result`: the default branch; `answers`, per idea whose answer applied, its number, the `verb`, who
chose it (`by`), and `outcome` (`discussing`, `parked`, `dropped`, or `deferred` with the reason when
a write did not go through); and `ideas`, per idea, its number, `outcome` (`triaged`, `skipped`,
`failed`, or `deferred`), the class and `duplicateOf` when triaged, and the reason otherwise.
`effects`: `comment`, `label`, and `close-issue`; with `--dry-run` the model is still asked, and the
writes are planned and not made.
