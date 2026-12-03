# Tasks

A task is one step of a recipe as it runs on one work, or one judgment call a stage makes around
its work. An agent task has a task kind; a deterministic step has none.

## Task kinds

A task kind fixes what an agent task is: its mode, the schema of its result, its kind prompt layer,
and the intents its reports may propose. The schemas are in the
[agent contract](../interfaces/agent-contract.md#result-schemas).

| Mode       | Tools                                             | Returns                                      | Never                               |
| ---------- | ------------------------------------------------- | -------------------------------------------- | ----------------------------------- |
| `judgment` | Read-only                                         | A report with a typed result                 | Edits files                         |
| `edit`     | Read and edit files in one worktree, run commands | A working-tree diff and a report of the edit | Commits, pushes, or calls the forge |

The runner runs edit steps; judgment tasks are calls a stage makes itself, outside a recipe's steps.

| Task kind             | Mode     | Used by                                                                                                                           |
| --------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `review`              | judgment | Review: the review of a pull request, alone or as a [panel](attempts.md)                                                          |
| `dependency-review`   | judgment | Review: an update bot's pull request; the step of the `dependency-update` recipe                                                  |
| `refute`              | judgment | Review: a model finding, which must survive an attempt to prove it wrong before it counts                                         |
| `judge-case`          | judgment | Verify: a claim case whose expected output no exact text can state                                                                |
| `classify-work`       | judgment | Build (planned issues), Verify and Review (a person's pull request): [classification](classification.md)                          |
| `judge-tradeoff`      | judgment | Verify: whether a pull request's stated intent justifies a neutral [trade-off](../stages/verify/tradeoff.md#intent-check), opt-in |
| `draft-release-notes` | judgment | Release: the prose of a candidate's notes; the step of the `release` recipe                                                       |
| `rank`                | judgment | Improve and issue triage: reordering a bounded list code found, when policy enables it                                            |
| `triage-idea`         | judgment | Issue triage: an idea issue checked against the purpose                                                                           |
| `build-round`         | judgment | Build: one discussion round on an idea                                                                                            |
| `plan-spec`           | judgment | Build: an approved spec split into planned issues (child work)                                                                    |
| `draft-claim-cases`   | judgment | `feature:cases --pr`: cases for uncovered claims                                                                                  |
| `draft-model`         | judgment | `repo:init --draft`: a first purpose, features, and knowledge                                                                     |
| `investigate-setup`   | judgment | `repo:init --investigate`: setup and smoke commands                                                                               |
| `implement-plan`      | edit     | Build: the `implement` step, the `bugfix` recipe's `fix`, and the `refactor` step                                                 |
| `reproduce-bug`       | edit     | Build: the `bugfix` recipe's `reproduce` step                                                                                     |
| `fix-signals`         | edit     | Improve: the `improve-fix` recipe's `fix` step                                                                                    |
| `repair-tests`        | edit     | Revise: failing tests on an external pull request                                                                                 |
| `resolve-conflicts`   | edit     | Revise: merge conflicts with the base                                                                                             |

A plugin may register a task kind of its own; the runner runs only edit kinds of the agent
contract, whose reply checks and kind layer the stages supply.

## Prompt layers

Code writes every prompt, in layers. The stable ones form the system prompt, so runners can cache
it; the task's goal, context, attachments, and constraints form the user prompt.

| Layer        | Source                                                                              | Overridable |
| ------------ | ----------------------------------------------------------------------------------- | ----------- |
| `contract`   | Role, safety, the kind's allowed intents, the evidence rule, the reply schema       | No          |
| `kind`       | The task's instructions: fixed per kind, never carrying task data                   | No          |
| `work-type`  | The work type's own guidance, then `recipes.<workType>.guidance` (base, then owner) | Adds only   |
| `repository` | `.tolva/knowledge.md` and `.tolva/prompts/<kind>.md` on the base branch             | Adds only   |
| `owner`      | `agents.guidance` in the owner config                                               | Adds only   |

- **System and user prompt.** The system prompt is the layers above, in that order, each a labelled
  block (`<tolva-contract>`, `<tolva-kind>`, `<tolva-work-type>`, `<tolva-repository>`,
  `<tolva-owner>`). Every guidance block says it cannot change the contract, and a guidance text
  that tries to close its own block has the closing tag escaped. A runner that cannot take a system
  prompt gets it prepended to the user prompt.
- **Untrusted data.** Text from outside tolva's code (pull requests, diffs, findings, test output,
  issues and comments, release notes, the purpose and features, model output) is only ever task
  data in the user prompt, so it never gains the authority of the system prompt. A test builds
  every kind's task with one marker string in every input and fails if it reaches the system prompt.
- **From the base branch.** The repository layer and the work-type guidance file are read with the
  config from the base branch commit, never from the working tree or a pull request head, so a
  change cannot steer the agents that judge it. Each guidance file is cut at 20,000 characters.
- **Recorded by digest.** Each task's `agent/task` record keeps the name, digest, and size of every
  non-empty layer, not its text, so the run log shows which guidance a call ran under.

```yaml
# ~/.config/tolva/config.yml
agents:
  guidance: Prefer small pull requests and explain trade-offs in the summary.
```

How a task becomes a prompt, and how runners receive the two parts, is in the
[agent contract](../interfaces/agent-contract.md#prompt).
