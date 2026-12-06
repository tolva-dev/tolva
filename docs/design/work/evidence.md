# Evidence and gates

Evidence is how a recipe shows a person, and later steps, why a step passed: the failing test a
reproduction wrote, the red-on-base, green-on-head run that proves it, the differential that shows a
refactor kept behavior. Gates are the [verification](../stages/verify/README.md) principle applied
inside the work: whoever wrote a change never grades it, so every gate is code.

## Gates and evidence

- **A gate stops the recipe.** Every step is a gate unless it says otherwise; the first failing gate
  ends the recipe as `failed`, and the outcome names it.
- **Required evidence.** A step may require evidence of a kind. A passing step that left none of
  that kind fails, even when its own checks passed.
- **Evidence from checked values.** An agent step's evidence comes from the value its checks
  accepted (for a reproduction, the test files it added), never from model-written fields. A
  deterministic step's evidence is what its code saw.
- **Later steps read it.** A deterministic step reads the evidence of earlier steps: `red-green`
  runs the reproduction's test files on the base.

## Recipe result

When a recipe has run, its result is a `recipe/result` event ([run log](../structure/run-log.md#kinds)):
every step's status, detail, agent, attempt kept, and evidence (never the edit itself), each step's
attempts, the test command its gates ran (`revise.test`), and the subject its agent calls are
recorded on. A `perf` recipe also records `bench`: each benchmark of the head against the base as
its `bench` gate measured them on one machine, each side's value, samples, and standard deviation,
the change in percent, and whether it is faster, slower, or unchanged beyond the noise.

| Run                  | Recorded on                                                  | At                                 |
| -------------------- | ------------------------------------------------------------ | ---------------------------------- |
| Opens a pull request | The pull request                                             | The commit tolva opened            |
| Opens none           | The work's own subject: the planned issue, or the repository | The commit the recipe started from |

A run opens no pull request when a gate failed, an agent blocked or declined, a replan went over the
diff budget, or the proposal was held or stale.

## Pull request body

Build and Improve add a **Recipe evidence** block to the body of the pull request they open when the
recipe proved more than its edit: a step left evidence (a gate), or a step ran several attempts. It
has:

- one table row per step: gate, agent, attempt kept, and evidence with its paths;
- one line per step that ran attempts: the strategy, each attempt's agent, gate, new signals, and
  diff lines, the one kept, and those the budget skipped;
- a `perf` recipe's benchmarks: base and head with their samples, the change, and the outcome;
- the test command, and the `tolva operate:log` command that lists the recorded attempts.

A single edit that passed its checks (`implement`, `improve-fix` with one attempt) adds nothing.

## Verify report

For a pull request from `build` or `improve`, Verify reads the latest `recipe/result` of the pull
request, rather than parsing the body, and renders the same lines as a collapsed **Recipe evidence**
section, with paths linked into the commit tolva opened ([report](../stages/verify/report.md#layout)).

- **It informs.** The section never changes the verdict.
- **Gates on later heads.** The evidence is for the commit tolva opened. When the head has moved
  since (Revise or a person pushed), Verify runs the recipe's deterministic steps again on the new
  head, and records the result as a fresh `recipe/result` on the pull request at that head (stage
  `verify`), which the section then shows.
  - **Agents never run.** Each agent step is replayed from the recorded result, with its status and
    evidence (the reproduction's test files); only gates run, with the same conditions and required
    evidence as the first time. Base is the merge base of the head and the base branch.
  - **Trust.** Gates run the pull request's tests, so they run on this machine only with the owner's
    `runtime.local: true`, like the runtime methods, and never under `--ci` (the recorded result
    lives in the local run log).
  - **Bounds.** The test command is `revise.test` from the base branch. All test runs of one re-run
    share 600 seconds; a run still going then fails, and none starts after it. A head that already
    has a result is not run again.
  - **Stale marking.** When the gates cannot run again (no opt-in, `--ci`, no `revise.test`, the
    recipe no longer registered or its agent steps not recorded, a recipe that benchmarks, whose
    runs take longer than the re-run's bound, or a failure), the section is marked
    stale (`info`), names both commits, and says why the gates were not run again.
