# LLM boundaries

tolva calls language models, but it does not run them as coding agents that pick their own work,
drive git, and talk to GitHub. A model call is a bounded step inside a pipeline that code owns:
code decides when it runs, assembles what it sees, limits what it may touch, checks what it returns,
and performs every write that leaves the machine.

## Two kinds of calls

|          | Judgment                                                                         | Bounded edit                                                                        |
| -------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Input    | Context assembled by code                                                        | A brief: the signal or plan item, files, constraints, a command                     |
| Tools    | Read-only                                                                        | Read and edit files in one worktree, run allowed commands                           |
| Output   | A report with a typed result ([agent contract](../interfaces/agent-contract.md)) | A working-tree diff and a report of what it changed and why                         |
| Never    | Edits files                                                                      | Commits, pushes, or calls the forge                                                 |
| Examples | Reviews, refutation, issue triage, Build rounds, report prose                    | `fixable: agent` signals, Revise fixes, one planned Build issue, `repo:init` drafts |

Both kinds take a task and return a report in one shared format, the [agent contract](../interfaces/agent-contract.md).

A judgment call that would need edits to answer is a bounded edit. A bounded edit that would need
judgment beyond its brief stops and reports `blocked` with what it needs; it does not widen its own scope.

## Intents, not actions

Every write outside the worktree is performed by code from an intent the call returned:

| Write                                     | Performed by                                                |
| ----------------------------------------- | ----------------------------------------------------------- |
| Commit and push                           | `stage:*` after the post-checks below pass                  |
| Open or update a pull request             | `stage:*`, with title and body filled from typed fields     |
| Create, comment on, or close an issue     | The [issues](issues.md) ledger, deduplicated by fingerprint |
| Labels, statuses, check runs              | `stage:*` and the [reconcile](reconcile.md) executor        |
| Review comments, approve, request changes | `stage:review`, under the trust level the policy grants     |
| Merge                                     | `stage:land` only, from a reconcile decision                |

Each of these is a [write](writes.md) performed by one writer, which owns identity, markers, the
hold, compare-and-set, and rate limits. A model never holds the forge token. An intent it returns is validated in one place, `screenIntents`
(schema, allowed kinds for this stage, the trust the repository's policy grants, rate limits), and
may be dropped with the reason recorded ([intents](../interfaces/agent-contract.md#intents)); it is
a proposal, never an instruction.

Agent CLIs run with an allowlisted environment: what they need to start and log in (`PATH`, `HOME`,
locale, proxies, `XDG_*`, and the prefixes their runner declares, such as Claude's `ANTHROPIC_*`
and `CLAUDE_*` or Codex's `OPENAI_*` and `CODEX_*`), never `GH_*`, `GITHUB_*`, `GITLAB_*`, `GIT_*`, `TOLVA_*`, or the prefixes the loaded forge plugins declare
(`credentialEnvPrefixes`). The owner config's `agents.env` names extra variables to
pass, such as cloud credentials for a hosted model; forge credentials are dropped even when named.

## Before a call

- **Code finds the work.** A model is never asked what to work on; it gets one signal group, one
  pull request head, one discussion round, or one planned issue. Where policy enables it, a model
  may order a short list of work code already found, within one priority tier; it never adds or
  drops an item, and the deterministic order stands when it fails ([scheduler](scheduler.md#bounded-judgment)).
- **Code gathers the context.** Files, diffs, release notes, linked issues, and prior verdicts are
  fetched deterministically and passed in, instead of letting the model browse for them.
- **Code runs what is known.** Linters, formatters, deterministic fixes, and test runs happen before
  and after the call; the model sees their remaining failures as structured input.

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

## After a call

| Check              | Applies to   | On failure                                          |
| ------------------ | ------------ | --------------------------------------------------- |
| Schema             | Both         | Re-prompt the same session once with the violations |
| Test weakening     | Bounded edit | Reject: assertions removed or tests skipped         |
| Changes vs diff    | Bounded edit | Shown to people when they differ; not a gate        |
| Rule re-run, guard | Bounded edit | Re-prompt with the remaining signals                |
| Round limit        | Both         | Stop and hand back: Revise or the owner decides     |

The round limit is small (two by default): a change that does not converge is a signal for a
person, not for more model time. A model never grades its own output; the verdict that lets a change
merge comes from [Verify](../stages/verify/README.md), run separately.

## Budgets

Each call runs under a time and cost budget from the owner config. Exceeding it ends the call as
`failed` with the reason, and the run log records the cost of every call.

```yaml
# ~/.config/tolva/config.yml
agents:
  budget:
    timeoutMs: 1200000 # per call; twenty minutes by default
    maxCostUsd: 2 # per call; none by default
    kinds: { review: { timeoutMs: 600000 } } # per agent kind, over the general budget
    daily: { calls: 200, costUsd: 20, kinds: { review: { costUsd: 5 } } } # per repository and day
```

A repository's `.tolva/config.yml` takes the same `agents.budget` and may only lower each value;
the deprecated `review.budgetMinutes` lowers the review timeout. Callers build every task's budget
with one helper, `taskBudget(ctx, kind, { repo, work })` (`packages/cli/src/runtime/limits/`), which
also caps `maxCostUsd` at what the day's budgets have left. `runTask` enforces it on its clock:

| Budget       | When                           | Outcome                                                                          |
| ------------ | ------------------------------ | -------------------------------------------------------------------------------- |
| `timeoutMs`  | Each round                     | The runner gets only the time left; a reply at or past it fails the call         |
| `maxCostUsd` | After a round, before the next | No further round starts; a reply that fits is kept, one that needs another fails |
| Daily        | Before a call, and admission   | The call is skipped (`review` reports `skipped` with the reason) or `limited`    |

Daily budgets are counted from today's (UTC) `agent/report` events of the repository: in total and
for the kind of work the event's `stage` names. Without a run log (a plain CLI run) a command only
sees the events it recorded itself. An edit call (`runEdit`) asks a partial reply again only under
what its budget has left after the earlier replies; a review's refutations share the review's
timeout as one deadline. Some work also caps its calls per run, such as `stage:verify`'s
`judge-case` calls ([judged cases](../stages/verify/runtime.md#judged-cases)).
