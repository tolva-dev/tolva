# Recipes

A recipe is the ordered steps that do one or more work types. The plugin contract is in
[interfaces/recipes.md](../interfaces/recipes.md#contract); this page says what the parts mean.

## Steps

| Part              | What it does                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| Agent step        | Names a task kind. The stage running the recipe binds it to an agent, the task, and the checks    |
| Deterministic     | Code in the plugin. It reads earlier steps and probes the work's worktree; it never calls a model |
| Condition         | `when`: the step runs only if named earlier steps ended in the listed statuses; skipped otherwise |
| Gate              | A failing step stops the recipe, unless it says `gate: false`                                     |
| Required evidence | `evidence`: a passing step that left no evidence of that kind fails                               |

- **Agent steps hold no prompt.** The recipe names the task kind; the stage builds the task from the
  work (its goal, context, and checks) and gives the step its agent. An agent step's evidence comes
  from the value its checks accepted, never from fields the model wrote.
- **Deterministic steps probe.** They see the files the work changed against the base, whether a
  path is a test, and test runs at the base (optionally with files from the work copied over it) or
  at the head. The test command is the base branch's `revise.test`.
- **Conditions read the past only.** A condition names earlier steps, so a recipe is a plain sequence
  with skips; a recipe whose condition names a later or unknown step, or two steps with one id, is
  refused before anything runs.
- **The outcome.** A recipe is `passed`, or `failed` with the gate that stopped it, and lists every
  step that ran or was skipped with its status, detail, and evidence. What the outcome means (a pull
  request, a comment, a hold) stays with the stage.

## Built-in work types

| Work type           | Summary                                                               | Rule                                                                                                                      | Guidance |
| ------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------- |
| `feature-slice`     | One planned pull request of an approved spec                          | None: Build's fallback                                                                                                    | None     |
| `signal-fix`        | Findings of one rule, fixed without changing behavior                 | Origin `improve` with a rule                                                                                              | None     |
| `perf-improve`      | A benchmark made faster without changing behavior, each step measured | Origin `improve` with a `bench` rule (`bench/…` or the branch slug `bench-…`), priority 5, so it wins over `improve-rule` | Yes      |
| `bug-fix`           | A reported bug: reproduced by a failing test first, then fixed        | A `bug` label (`bug`, `type: bug`, `kind/bug`, `…:bug`)                                                                   | Yes      |
| `refactor`          | A change of structure whose tests behave the same                     | A `refactor` label (`refactor`, `refactoring`, `type: refactor`, `kind/refactor`)                                         | Yes      |
| `dependency-update` | An update bot's dependency update, judged by its upstream change      | Origin `dependency` with a dependency, priority 10, so it wins over the label rules                                       | Yes      |
| `release`           | A release candidate: the next version, its notes, its manifests       | None: its pull request carries the work-type marker (plan)                                                                | Yes      |

A work type's guidance is the first part of the work-type [prompt layer](tasks.md#prompt-layers).

## Built-in recipes

| Recipe              | Work type           | Steps                                                                                           | Run by                         |
| ------------------- | ------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------ |
| `implement`         | `feature-slice`     | `implement` (`implement-plan`)                                                                  | Build                          |
| `improve-fix`       | `signal-fix`        | `fix` (`fix-signals`)                                                                           | Improve                        |
| `perf`              | `perf-improve`      | `profile` → `climb` (`fix-signals`, climbing) → `differential` → `bench`                        | Improve                        |
| `bugfix`            | `bug-fix`           | `reproduce` (`reproduce-bug`, evidence `failing-test`) → `fix` (`implement-plan`) → `red-green` | Build                          |
| `refactor`          | `refactor`          | `refactor` (`implement-plan`) → `differential`                                                  | Build                          |
| `dependency-update` | `dependency-update` | `review` (`dependency-review`)                                                                  | None; names Review's judgment  |
| `release`           | `release`           | `notes` (`draft-release-notes`)                                                                 | None; `stage:release` calls it |

- **`implement` and `improve-fix`** are one edit task each, decided by the stage's checks: the
  repository's tests and the test-weakening refusal for `implement-plan`; the rule re-run, the
  tests, and the change limits for `fix-signals`.
- **`perf`.** `profile` benchmarks the base with the repository's bench command (`revise.bench`)
  and fails without one; its evidence is the base's numbers. `climb` is one `fix-signals` edit per
  round under the [`climb` strategy](attempts.md#climbing), each round judged by Improve's bench
  judge rather than the model: no test file changed, the tests pass, no benchmark slower than the
  round before, and a benchmark the signals name faster than it, beyond the `bench` module's
  threshold and noise. `differential` then requires the unchanged tests to pass on the base and the
  head, and `bench` benchmarks both on the same machine: something faster beyond the noise and
  nothing slower, with the comparison as evidence.
- **`bugfix`.** `reproduce` writes tests that fail because of the bug and nothing else: a change to
  anything but test files, or one that weakens a test, is refused. `fix` runs only after a passing
  reproduction, under the planned issue's checks. `red-green` runs the tests at the base with the
  reproduction's test files copied over it, which must fail, then at the head, which must pass.
  With no test command it fails, since a bug fix without a runnable reproduction proves nothing.
- **`refactor`.** `differential` fails when the refactor changed a test file, then requires the
  tests to pass at the base and at the head alike.
- **`dependency-update`.** An update bot's pull request is never built by tolva, so the type has a
  recipe of its own rather than reusing an edit recipe, which would let Build classify a planned
  issue as it. Its one step names the judgment Review already makes on the update, so
  `recipes.dependency-update` sets that call's agent, guidance, and budget. The runner does not run
  judgment steps, and no stage runs this recipe as steps.

- **`release`.** [Release](../stages/release.md) builds its candidate with code (version, notes,
  manifests, changelog) and makes one judgment call, the notes' prose, which this recipe's one step
  names, so `recipes.release` sets its agent, guidance, and budget. Build cannot run it, and Verify
  reads the type from the candidate's marker to compare it with the last release tag.

In Build, the pull request is opened from the last agent step's edit when the recipe passes; a
failing gate is a rejected round that names the gate.
