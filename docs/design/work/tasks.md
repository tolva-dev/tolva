# Tasks

## Prompt layers

Code writes every prompt, in layers. The stable ones form the system prompt, so runners can cache
it; the task's goal, context, attachments, and constraints form the user prompt. Text from outside
tolva's code (pull requests, diffs, findings, test output, issues, model output) is only ever task
data in the user prompt, so it never gains the authority of the system prompt.

| Layer        | Source                                                                           | Overridable |
| ------------ | -------------------------------------------------------------------------------- | ----------- |
| `contract`   | `contractPrompt(kind)`: role, safety, the kind's intents, evidence, reply schema | Never       |
| `kind`       | The task's `instructions`: fixed per kind, never carrying task data              | No          |
| `work-type`  | `recipes.<workType>.guidance`: a base-branch file, then the owner's text         | Adds only   |
| `repository` | `.tolva/knowledge.md` and `.tolva/prompts/<kind>.md` on the base branch          | Adds only   |
| `owner`      | `agents.guidance` in the owner config                                            | Adds only   |

Each layer is a labelled block (`<tolva-contract>`, `<tolva-kind>`, `<tolva-work-type>`,
`<tolva-repository>`, `<tolva-owner>`), and every guidance block says it cannot change the contract;
a guidance text that tries to close its own block has the closing tag escaped. The repository layer
is read with the config from the base branch commit (`basePolicy`, `defaultPolicy`), never from the
working tree or a pull request head, so a change cannot steer the agents that judge it. Each file is
cut at 20,000 characters. The picked agents carry the repository's and the owner's guidance, and
`runTask` adds the repository layer for the task's kind ([agent contract](../interfaces/agent-contract.md#prompt)).

```yaml
# ~/.config/tolva/config.yml
agents:
  guidance: Prefer small pull requests and explain trade-offs in the summary.
```

### Layered prompts

A task kind's system prompt is built from layers ([prompt layers](#prompt-layers)): the
contract layer (schema, safety, intents, evidence; never overridable), the task kind layer, then
guidance for the work type (`guidance.workType` on the task: the classified work type's own
`guidance`, then `recipes.<workType>.guidance`, [configuration](configuration.md)), the repository
(from the base branch), and the owner. `TaskKind.prompt` is still empty: each kind's prompt function
(`implementTask`, `fixTask`, `reproduceTask` in `runtime/recipes/`) writes fixed instructions and
attaches the task's data, which stays in the user prompt.
