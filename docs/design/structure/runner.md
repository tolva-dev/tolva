# Runner

The code that runs the [work model](../work/README.md). The runner is in
`packages/cli/src/runtime/recipes/`; the stages that call it bind its agent steps.

## Code map

| File                    | Role                                                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `run.ts`                | `runRecipe(recipe, run)`: validates, then runs the steps in order and returns a typed `RecipeOutcome`                       |
| `agent.ts`              | `bindAgent(binding)`: one agent step as a `runEdit` call recorded with `editEvents`; `stepEdit` reads its edit outcome back |
| `validate.ts`           | `assertRunnable`: refuses repeated step ids, conditions on later steps, unknown or judgment kinds, missing bindings, probes |
| `select.ts`             | `recipeOf(registry, id)` for an explicit choice; `recipeFor(registry, workType)`, exactly one recipe                        |
| `classify.ts`           | `doableTypes`, `classifyWork`: a work's type, deterministic first; `typeSettings`: its settings and guidance                |
| `classify-task.ts`      | `classifyTask(work, candidates, revision)`: the bounded `classify-work` task                                                |
| `reproduce-task.ts`     | `reproduceTask`: the `reproduce-bug` task of the `bugfix` recipe's `reproduce` step                                         |
| `probes.ts`             | `worktreeProbes(path, { base, test, isTest })`: the step context of a work's worktree                                       |
| `bench.ts`              | `benchMeter(root, setup)`: `revise.bench` in any tree, the base once, `revise.profile` once, and the step context's `bench` |
| `settings.ts`           | `recipeSettings(ctx, workType)`: a work type's [configuration](../work/configuration.md); `withWorkType`; `configuresTypes` |
| `attempts/strategy.ts`  | `singleAttempt`, the default; the budget check shared by every strategy of several attempts                                 |
| `attempts/retry.ts`     | `retry`: again while the step fails; the last attempt is the record                                                         |
| `attempts/best-of.ts`   | `bestOf`: attempts one after another, measured and kept with `pickAttempt`                                                  |
| `attempts/climb.ts`     | `climb`: rounds while each passes, the last passing one the record                                                          |
| `attempts/climb-run.ts` | `climbIn`: each round in a fresh worktree of the work so far, a passing round adopted before the next                       |
| `attempts/choose.ts`    | `editAttempt`: an edit step's strategy from its task kind's setting (`retry: N` is N more tries)                            |
| `attempts/edit-run.ts`  | `editAttempts`: the attempt hook Build and Improve pass to `runRecipe`, with each attempt's `cwd`                           |
| `attempts/worktrees.ts` | `attemptTrees(path, base)`: one detached worktree per attempt; `adopt`; `productDiffLines`                                  |
| `attempts/signals.ts`   | `newSignalCounter`: an attempt's new signals against the work so far; missing when a measurement fails                      |
| `attempts/record.ts`    | `stampAttempt`: the attempt index on `agent/task` and `agent/report`; `attemptResultEvent`                                  |
| `evidence/collect.ts`   | `collectAttempts`, `recipeResultOf`, `recipeResultEvent`, `recipeResultOn` ([evidence](../work/evidence.md))                |
| `evidence/render.ts`    | `showsEvidence`, `evidenceBlock`, `evidenceLines`                                                                           |
| `evidence/bench.ts`     | `recordedBench`, `benchTable`: a perf recipe's benchmarks as recorded and as the before and after table                     |

Elsewhere:

| Where                                                  | Role                                                                                                       |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `packages/core/src/flow/attempts.ts`                   | `pickAttempt`, `compareAttempts`: the selection order of best-of-N                                         |
| `packages/core/src/judgment/panel.ts`                  | `panelVerdict`, `mergeFindings`: a panel's combine rule                                                    |
| `packages/core/src/outbound/work-type-marker.ts`       | The work-type marker the writer renders into a Build pull request                                          |
| `packages/cli/src/runtime/limits/work.ts`              | `workSpend`, `withinWork`, `overWorkBudget`: one work's budget over its steps and attempts                 |
| `packages/cli/src/commands/stage/build/implement-*.ts` | Build: classification (`implement-classify.ts`), bindings of `implement-plan` and `reproduce-bug`, the run |
| `packages/cli/src/commands/stage/improve/agent-fix.ts` | Improve: the `improve-fix` recipe, chosen by id                                                            |
| `packages/cli/src/commands/stage/improve/perf-*.ts`    | Improve: the `perf` recipe of `perf-improve` (`work-type.ts` types a candidate), its bench judge and task  |
| `packages/cli/src/commands/stage/verify/work-type/`    | Verify and Review: a pull request's profile, override, plan, judgment, and record                          |
| `packages/cli/src/commands/stage/review/panel*.ts`     | Review: the panel's reviews, refutation rounds, and budget                                                 |
| `packages/plugins/recipes/builtin/`                    | The built-in work types, task kinds, recipes, and gates                                                    |

## Running a recipe

The outcome lists every step that ran or was skipped with its status, detail, evidence, and, for an
agent step, its agent and edit outcome; it is `passed`, or `failed` with the gate that stopped it.
Each agent call is recorded as `agent/task` and `agent/report` events under the stage and subject
the binding gives ([run log](run-log.md)). The runner writes nothing else; what the outcome means (a
pull request, a comment, a hold) stays with the stage.

A binding is built per step from the earlier steps' records when the step starts, so a later step
can read what an earlier one produced (the `bugfix` recipe's `fix` runs in the tree its reproduction
left).

## Attempts

Every step that runs goes through `RecipeRun.attempt(step, execute)`, which runs it once when
omitted. A strategy calls `execute(attempt?)` once per attempt with `{ index }`; the binding of an
agent step is built per attempt with that index, so each attempt can have its own worktree or
agent, and `stampAttempt` puts the index on the attempt's events. The single attempt passes no
index.

Under `editAttempts`, `attemptTrees(path, base)` gives each attempt a detached worktree of the base
with the work's changes so far applied (earlier steps' kept edits included), the binding works there
(`cwd(attempt)`), and `adopt(k)` replaces the work's worktree with the kept attempt's changes before
the next step runs. Best-of-N measures passing attempts with `productDiffLines` and the stage's
`signalProbe` (the repository's checks as `signalsIn` runs them), then keeps the first by
`pickAttempt`. The work's budget is one `workSpend` per work: every call's cost is capped by
`withinWork`, and every strategy asks `stop(next)` before an attempt after the first.
