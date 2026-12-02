# Work

Every kind of work tolva does with an agent used to be one hard-coded call: Build implemented every
planned issue with the same `implement-plan` edit, and Improve fixed every rule's findings with the
same `fix-signals` edit. Recipes make the shape of the work data: which tasks run, in what order,
under which conditions and gates, and with what evidence. A new kind of work, a new task, or a new
gate is a plugin; no stage changes. Umbrella issue #315.

The work model is split across this directory: [classification](classification.md), [recipes](recipes.md), [tasks](tasks.md), [attempts](attempts.md), [evidence](evidence.md), and [configuration](configuration.md).

## Model

```
work type ─1:1─ recipe       (which tasks, in what order, under which gates)
work      ─1:N─ child work   (decomposition, a DAG)
work      ─1:N─ task         (one recipe step: reproduce / implement / verify / review …)
task      ─N:1─ task kind    (an agent kind; a deterministic step has none)
task kind ─1:1─ system prompt = contract layer + kind layer, plus work-type, repository, owner layers
task      ─1:N─ attempt      (retry, best-of-N, panel member)
```

| Term          | What it is                                                                            | Today                                                                                                |
| ------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Work          | One thing worth doing on one subject: a planned issue, a rule's findings, a bug       | A [work item](../structure/scheduler.md#work-item) (`improve`, `revise`, …) or a planned Build issue |
| Work type     | What kind of work it is: `feature-slice`, `signal-fix`, `bug-fix`, `refactor`, …      | [Classified](classification.md) per planned issue and pull request; implied by Improve               |
| Recipe        | The ordered steps that do a work type                                                 | The call sequence inside a stage                                                                     |
| Child work    | Work a parent splits into, each with its own type and recipe                          | `plan-spec` items, one planned issue each                                                            |
| Task          | One step of a recipe as it runs on one work: an agent call or a deterministic step    | One `runTask` or `runEdit` call, recorded as `agent/task` and `agent/report`                         |
| Task kind     | What an agent task is: mode, result schema, prompt layer, allowed intents             | An [agent kind](../interfaces/agent-contract.md#result-schemas) in `agentKinds`                      |
| System prompt | The task kind's prompt, built from layers ([layered prompts](tasks.md#prompt-layers)) | One prompt function per kind in its stage                                                            |
| Attempt       | One try of a task: a retry, one of best-of-N, one panel member                        | An [attempt strategy](attempts.md) around a step; one attempt unless the caller picks one            |

A work type maps to exactly one recipe; one recipe may do several work types. Which type a work has
is decided by [classification](classification.md); a caller that does not classify yet (Improve)
chooses its recipe explicitly by id.
