# Runner

`packages/cli/src/runtime/recipes/` runs a recipe for a caller:

| File               | Role                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `run.ts`           | `runRecipe(recipe, run)`: validates, then runs the steps in order and returns a typed `RecipeOutcome`                        |
| `agent.ts`         | `bindAgent(binding)`: one agent step as a `runEdit` call recorded with `editEvents`; `stepEdit` reads it                     |
| `validate.ts`      | refuses repeated step ids, conditions on later steps, unknown or judgment kinds, missing bindings, probes                    |
| `select.ts`        | `recipeOf(registry, id)` for an explicit choice; `recipeFor(registry, workType)`, exactly one recipe                         |
| `classify.ts`      | `doableTypes`, `classifyWork`: a work's type, deterministic first; `typeSettings`: its settings and guidance                 |
| `classify-task.ts` | `classifyTask(work, candidates, revision)`: the bounded `classify-work` judgment task                                        |
| `probes.ts`        | `worktreeProbes(path, { base, test, isTest })`: the step context of a work's worktree                                        |
| `settings.ts`      | `recipeSettings(ctx, workType)`: a work type's [configuration](../work/configuration.md); `withWorkType` sets its guidance   |
| `evidence/`        | `collectAttempts`, `recipeResultOf`, `recipeResultEvent`; `evidenceLines`, `evidenceBlock` ([evidence](../work/evidence.md)) |

The outcome lists every step that ran or was skipped with its status, detail, evidence, and, for an
agent step, its edit outcome; it is `passed`, or `failed` with the gate that stopped it. Each agent
call is recorded exactly as before: one `agent/task` per call and one `agent/report` per reply or
runner failure, under the stage and subject the binding gives ([run log](run-log.md)). The runner
writes nothing else; what the outcome means (a pull request, a comment, a hold) stays with the
stage.

**Attempts.** Every step that runs goes through one function, `RecipeRun.attempt(step, execute)`,
which runs it once when omitted ([attempts](../work/attempts.md)).
