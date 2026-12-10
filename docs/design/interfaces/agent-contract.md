# Agent contract

Every model call in tolva goes through one interface: tolva sends a **task**, a runner returns a
**report**. A runner is anything that can do the work: the Claude Code and Codex CLIs on the owner's
machine, a hosted model API, a sandboxed remote runner, or an external service whose output an
adapter normalizes. Everything specific to one runner stays in its adapter; stages only see tasks and
reports.

The contract is the boundary [LLM boundaries](../structure/llm.md) describes, made concrete: code assembles the
task, the model fills the report, and code decides what happens next. It is versioned and published
with the plugin types, so other runners and tools can implement it.

## Task

What tolva asks for. Built entirely by code.

```jsonc
{
  "schema": "tolva.agent-task/v1",
  "id": "01JD…", // unique per call, echoed in the report
  "kind": "repair-tests", // the task kind: selects the instructions and the result schema
  "mode": "edit", // judgment: read-only | edit: may change files in the worktree
  "goal": "Make the failing tests pass without weakening them.",
  "instructions": "…", // the kind layer: the same for every task of the kind, no task data
  "context": {
    "repository": "tolva-dev/tolva",
    "head": "9a1b2c3…",
    "base": "f705d38…",
    "files": [{ "path": "src/order.ts", "why": "named in the failing test" }],
    "attachments": [{ "name": "test-output", "text": "…" }], // diffs, test output, release notes
  },
  "constraints": ["no-test-weakening", "no-shell", "keep-behavior"],
  "readDirs": ["/tmp/tolva-1000/run-…/revise-…/ci-logs"], // optional: readable outside the worktree
  "budget": { "timeoutMs": 600000, "maxCostUsd": 1.5 },
  "rounds": 2, // replies allowed, including corrections
  "session": "c-41…", // optional: continue an earlier call
  "guidance": { "workType": "…", "repository": "…", "owner": "…" }, // optional, adds only
}
```

`readDirs` names directories outside the worktree the agent may read with its file tools, such as
the failing CI job logs Revise writes ([revise](../stages/revise.md#repairing-failing-checks)): the
user prompt lists them, and the runner makes them readable (Claude Code `--add-dir`; Codex reads
every file in both sandboxes, so it needs no flag, and `--add-dir` would make the directory
writable). The run log keeps them in `agent/task`. No shell or other tool comes with them.

Code finds the work and gathers the context deterministically; a task never asks a model what to do
or where to look ([LLM boundaries](../structure/llm.md#before-a-call)).

## Prompt

`runTask` turns a task into one prompt in [layers](../work/tasks.md#prompt-layers):

- **System prompt**: the `contract` layer (`contractPrompt(kind)` in `@tolva/agents`: role, safety,
  the kind's allowed intents, the evidence rule, and the reply schema for runners without native
  structured output), the `kind` layer (`instructions`), then the guidance layers `work-type`,
  `repository`, and `owner` from `guidance`, each in its own labelled block that says it cannot
  change the contract. `promptLayers(task, schema?)` lists them, `systemPrompt(layers)` joins them.
- **User prompt**: `taskPrompt(task)`, the goal, the revisions, the files, the attachments, and the
  constraints.

Everything that comes from outside tolva's code (pull request titles, descriptions, and diffs,
findings, test output, issues and comments, release notes, the purpose and features, model-written
text) is task data: it goes into `context` (mostly `attachments`) and so into the user prompt, never
into `instructions`, which are fixed per kind (`rank` per list use, `draft-claim-cases` per whether a
pull request is attached). A test builds every kind's task through its command's builder with one
marker string in every input and fails if the marker reaches the system prompt. An edit call's
follow-up round (`runEdit`) keeps the instructions and adds what the checks left as a last
`Continue` attachment.

`guidance.workType` comes from the task's builder (`buildTask(kind, { guidance })`), which the
stage running a work type's recipe fills from `recipes.<workType>.guidance`
([recipe configuration](../work/configuration.md)). `repository` and `owner` come from the agent: `pickAgents` attaches the
guidance read with the config from the base branch commit (`.tolva/knowledge.md` and
`.tolva/prompts/<kind>.md`) and the owner config's `agents.guidance` (`guidedAgent`), and `runTask`
adds them for the task's kind (`withGuidance`); guidance the task already has wins.

`AgentPrompt` carries the two parts as `system` and `prompt`. A runner plugin that declares the
`systemPrompt` capability sends `system` as a system prompt (Claude Code
`--append-system-prompt-file`, Codex `-c developer_instructions=…`, prepended to the prompt when it
is too long for an argument); for every other runner `runTask` prepends it to `prompt`, so a runner
that cannot take a system prompt keeps working. A schema correction keeps the same system prompt.

## Report

What comes back. The model writes the first group of fields; the runner adds the second.

```jsonc
{
  "schema": "tolva.agent-report/v1",
  "task": { "id": "01JD…", "kind": "repair-tests" },

  // Written by the model, constrained by the JSON Schema for this kind
  "status": "blocked", // done | partial | blocked | declined
  "summary": "The failure comes from the new rounding rule in the spec, not from a bug…",
  "result": { "cause": "…" }, // per kind, see below
  "changes": [{ "path": "src/order.ts", "why": "round half up as the spec says" }],
  "blockers": [{ "kind": "decision", "detail": "Should totals round per line or per order?" }],
  "intents": [{ "kind": "comment", "body": "…" }],

  // Added by the runner, never by the model
  "run": {
    "agent": "claude",
    "model": "…",
    "session": "c-41…",
    "rounds": 1,
    "durationMs": 48211,
    "usage": {
      "inputTokens": 21034,
      "outputTokens": 1880,
      "cacheReadTokens": 18200,
      "cacheWriteTokens": 1400,
      "costUsd": 0.21,
    },
    // When the runner can tell: a flat-rate plan with its windows after the call, or "metered"
    "billing": {
      "mode": "subscription",
      "plan": "max",
      "windows": [{ "name": "weekly", "usedPercent": 26, "resetsAt": "2026-12-11T10:00:00.000Z" }],
    },
  },
}
```

| Field      | Meaning                                                                                            |
| ---------- | -------------------------------------------------------------------------------------------------- |
| `status`   | How the model sees its own outcome (below). Never makes a change pass.                             |
| `summary`  | One paragraph for people: what it did or found, in plain Markdown. At most 1,200 characters.       |
| `result`   | The typed answer for this kind: findings, a verdict, a draft. Empty object for pure edits.         |
| `changes`  | Edits only: each changed file with why. Compared with the actual diff for reporting, not policing. |
| `blockers` | Why it is not done: `decision`, `information`, `access`, `environment`, `scope`, or `capability`.  |
| `intents`  | Proposed writes beyond the worktree (below). Code may drop any of them.                            |

### Report status

| Status     | Means                                                          | What tolva does                                                                                    |
| ---------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `done`     | The task is complete as asked                                  | Runs its checks (tests, rule re-run, markers). Passing checks decide; failing ones make it partial |
| `partial`  | Some of it is done, the rest is not                            | Keeps what passes the checks; asks again in the same session while rounds remain                   |
| `blocked`  | It cannot finish without something only a person can give      | Stops for this head without spending more rounds; tells the owner with the summary and blockers    |
| `declined` | The task itself is wrong: a false positive, a style preference | Stops; the reason becomes evidence for a suppression proposal ([learning](../model/learning.md))   |

A runner failure (timeout, crash, a reply that still breaks the schema after the last round) is not a
status: the call ends as `failed` with the runner's reason, and the stage treats it like a failed
check.

## Result schemas

Each task kind owns a versioned result schema. Which stage or recipe uses each kind is listed in
[tasks](../work/tasks.md#task-kinds).

| Task kind             | Mode     | `result`                                                                                                                                                                                                                                               |
| --------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `review`              | judgment | `{ risk: { level, riskiest[] } \| null, findings[] }`; a finding is path, line, severity, title, reasoning, reproduction, suggestion                                                                                                                   |
| `dependency-review`   | judgment | Same as `review`, plus `upstream: { changes, touchesUsage }`: what changed upstream and whether it touches usage                                                                                                                                       |
| `refute`              | judgment | `{ verdict: confirmed \| refuted, reason }`                                                                                                                                                                                                            |
| `draft-model`         | judgment | `{ purpose: { summary, users, qualities, nonGoals }, features[], knowledge: { architecture, conventions[] } \| null }`; `qualities` has a weight for every aspect                                                                                      |
| `fix-signals`         | edit     | `{ resolved[], remaining[] }`: fingerprints it believes it fixed or left                                                                                                                                                                               |
| `repair-tests`        | edit     | `{ cause }`: why the tests failed                                                                                                                                                                                                                      |
| `resolve-conflicts`   | edit     | `{ files[]: { path, kept: ours \| theirs \| both \| rewritten, why } }`                                                                                                                                                                                |
| `rank`                | judgment | `{ order: id[], reasons[]: { id, reason } }`: the candidate ids reordered, each with a one-line reason                                                                                                                                                 |
| `triage-idea`         | judgment | `{ classification: in-scope \| non-goal \| duplicate \| bug, duplicateOf, reproduction, rationale }`; `duplicateOf` only for a duplicate, `reproduction` only for a bug                                                                                |
| `build-round`         | judgment | `{ summary, questions[]: { id, text, options[] }, specDraft: { goal, scope, nonGoals, acceptanceClaims[]: { feature, claim } } \| null, decisionsRecorded[] }`; at most five questions                                                                 |
| `draft-claim-cases`   | judgment | `{ cases[]: { feature, claim, run, exit, stdout, stderr }, proposed[]: { …, title } }`; code keeps a case only when `claim` is an uncovered claim of `feature` and `run` one plain local shell line; a proposed claim only for a `goal` or new feature |
| `investigate-setup`   | judgment | `{ setup, smoke[]: { name, run, stdout } }`; at most five checks; code keeps a command only when it is one plain local shell line, and writes it commented out                                                                                         |
| `judge-case`          | judgment | `{ verdict: pass \| fail, reason, evidence }`; `evidence` is text of the recorded output or null; code discards a `fail` quoting text the output lacks                                                                                                 |
| `plan-spec`           | judgment | `{ items[]: { key, title, body, featureClaims[]: { feature, claim }, dependsOn[], workType, diffBudget } }`; one to eight items, each one pull request; `dependsOn` names keys of earlier items                                                        |
| `implement-plan`      | edit     | `{ claims[]: { feature, claim, evidence } }`: each acceptance claim of the planned issue with the test or behavior that shows it                                                                                                                       |
| `reproduce-bug`       | edit     | `{ tests[]: { path, name }, cause }`: the tests it wrote that fail because of the bug, and what it believes causes it                                                                                                                                  |
| `classify-work`       | judgment | `{ workType, reason }`: one of the work types it was given for a free-text work (a planned issue, a person's pull request) no answer, rule, or plan typed; code keeps it only when it names one of them                                                |
| `judge-tradeoff`      | judgment | `{ justified: yes \| no \| unclear, reason }`: whether a pull request's stated intent justifies its neutral trade-off                                                                                                                                  |
| `draft-release-notes` | judgment | `{ summary, lines[]: { pull, text } }`: a release's summary and one line per merged pull request code collected                                                                                                                                        |

Reply schemas stay within strict structured output (Codex `--output-schema` sends them with
`strict: true`): every property is required and every object closed, so a value the model may leave
out is `null` rather than absent (a finding's `line`, `reproduction`, and `suggestion`; a review's
`risk`), and no result is an open-ended map. A test walks every reply schema to keep it so.

For judgment kinds, `partial` means the result holds what the model got to: the stage uses it as it
would a `done` one. `blocked` and `declined` mean the result is not an answer: `stage:review`
reports the review as unavailable (`review/unavailable`) with the summary and blockers, a blocked
`refute` leaves the finding unverified, and `repo:init --draft` keeps its templates and prints why.

How code uses each result beyond the status rules above:

| Task kind             | Intents                           | What code does with the result                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reproduce-bug`       | `comment`, `decision`, `followup` | Writes failing tests and nothing else; the `bugfix` [recipe](../work/recipes.md#built-in-recipes) proves them red on the base and green on the head in code, so the model-written `tests` only steer                                                                                                                                                                                               |
| `implement-plan`      | `comment`, `decision`, `followup` | The edit loop on one planned issue: its checks are the repository tests (`revise.test`) and the test-weakening refusal (claim cases are left to Verify); its `evidence` is shown in the pull request body, never trusted as a check                                                                                                                                                                |
| `plan-spec`           | None                              | `stage:build` refuses a plan whose keys repeat or reuse an earlier item's, whose dependencies point forward or outside the plan, whose claims are not the approved spec's or leave one of them to no item, whose work type is not registered, or whose diff budget is over the cap; it records a plan that holds and opens its issues through the writer. A blocked or declined call plans nothing |
| `build-round`         | None                              | `stage:build` writes its questions and spec draft through the writer; a blocked or declined round leaves the idea for the next run                                                                                                                                                                                                                                                                 |
| `triage-idea`         | None                              | `repo:triage` acts on the classification; a blocked or declined call, or a duplicate of an issue that is not an open idea, triages nothing                                                                                                                                                                                                                                                         |
| `classify-work`       | None                              | Kept only when it names a candidate; a failed, blocked, or declined call leaves the work to the caller's default ([classification](../work/classification.md))                                                                                                                                                                                                                                     |
| `draft-claim-cases`   | None                              | `feature:cases` writes the cases it keeps into a pull request; a blocked or declined call proposes nothing                                                                                                                                                                                                                                                                                         |
| `investigate-setup`   | None                              | `repo:init` writes the commands it keeps, commented out, into the configuration it proposes; a blocked or declined call adds nothing                                                                                                                                                                                                                                                               |
| `judge-case`          | None                              | `stage:verify` turns its verdict into the case's result; a failed, blocked, or declined call leaves the case not judged (`error`), which never blocks                                                                                                                                                                                                                                              |
| `judge-tradeoff`      | None                              | `stage:verify` shows a `done` answer beside the `tradeoff` decision as evidence ([intent check](../stages/verify/tradeoff.md#intent-check)); it changes no number, effect, or verdict, and any other call shows nothing                                                                                                                                                                            |
| `draft-release-notes` | None                              | `stage:release` puts a `done` answer's summary first in the notes and a line in place of each pull request's title; a line for a pull request it did not collect is dropped, every kept line is linked to its pull request by code, and any other call leaves the titles                                                                                                                           |
| `rank`                | None                              | Reorders a bounded list of candidate ids code produced ([bounded judgment](../structure/scheduler.md#bounded-judgment)); `order` must be exactly the input ids, or the call fails like a `blocked` one and the deterministic order stands                                                                                                                                                          |

## Enforcement

- **Schemas from code.** The report schema for a task kind (envelope plus its `result`) is defined once
  with zod in `@tolva/core` and exported as JSON Schema: `agentReplySchema(kind)` covers only the
  fields the model writes and is what runners constrain their output to; `agentReportSchema(kind)`
  is the whole report, the task echo and `run` included.
- **Layered prompts.** The contract layer is the same for every repository and comes first; no
  later layer can change it ([prompt](#prompt)).
- **Native structured output first.** A runner plugin declares the `structuredOutput` capability
  when its CLI can constrain the reply to a JSON Schema, and maps the schema to its own flag (Claude
  Code `--json-schema`, Codex `exec --output-schema <file>`); others get the schema in the prompt
  and the runtime extracts the JSON from the reply.
- **Always validated.** Code validates every report. A violation goes back to the same session once
  with the errors (never more replies than the task's `rounds`); after that the call fails.
- **One entry point.** `runTask(agent, task, { cwd })` in `@tolva/agents` builds the prompt from the
  task, sends it, validates the reply, and returns either the report with `run` filled (agent,
  model when the runner reports it, session, rounds, duration, summed usage, the latest billing) or `failed` with the
  reason and the same `run`. `buildTask(kind, fields)` fills the envelope, the mode from the kind,
  and empty defaults.
- **Status steers, checks decide.** No field in a report makes a change pass, merge, or skip a
  check. A report decides only whether to ask again, what to tell people, and which intents to
  consider.
- **One edit loop.** `runEdit(agent, task, { cwd, check })` in `@tolva/agents` acts on the status
  table above for edit kinds: `check` runs the stage's checks after every `done` or `partial` reply
  and returns what is left, which goes back to the same session while the task's rounds remain; a
  change that weakens tests is refused at once. It returns `passed`, `rejected`, `blocked`,
  `declined`, or `failed`, with every reply and the checks that followed it.

## Intents

| Intent     | Fields                  | Allowed for            | Performed by                                                                         |
| ---------- | ----------------------- | ---------------------- | ------------------------------------------------------------------------------------ |
| `comment`  | `body`                  | edit kinds, reviews    | The stage, on the pull request, with its marker                                      |
| `suppress` | `fingerprint`, `reason` | `fix-signals`, reviews | Recorded; meant for `stage:learn`, as a proposal to `.tolva/`                        |
| `decision` | `question`, `options[]` | edit kinds             | Recorded; meant for the [issues](../structure/issues.md) ledger, as a decision issue |
| `followup` | `title`, `body`         | edit kinds             | Recorded in the run log                                                              |

Reviews are `review` and `dependency-review`; `agentKinds` in `@tolva/plugin` lists each task kind's mode
and allowed intents. `screenIntents` in `@tolva/core` is the one place intents are judged, in this
order, and sorts each into `perform`, `record`, or `dropped` with the reason
([LLM boundaries](../structure/llm.md#intents-not-actions)):

| Check  | Dropped when                                                                                                 |
| ------ | ------------------------------------------------------------------------------------------------------------ |
| Schema | It does not match the intent schema (`does not match the intent schema`)                                     |
| Kind   | `agentKinds` does not allow it for the task's kind (`not allowed for <kind>`)                                |
| Trust  | The repository's policy drops the kind (`dropped by the intent policy`)                                      |
| Limit  | The report already has the most of that kind: one `comment`, ten `suppress`, one `decision`, five `followup` |

Trust is per intent kind: `perform`, `record`, or `drop`. The default, which is also the ceiling, is
`comment: perform` and `record` for the rest, since no stage performs them; `intents:` in
`.tolva/config.yml` may lower a kind (`comment: record` keeps comments in the run log only) and never
raise it. `intentRules` in the CLI's config runtime builds the rules: a report's comments share one
subject, head, and source, so their cap is also the shared `comment` write limit (`writes.limits`,
[rate limits](../structure/writes.md#rate-limits)); the kinds that are only recorded keep their
per-report caps. The edit stages perform `comment`
through the [writer](../structure/writes.md) on the pull request (Improve on the one it just opened)
and list the recorded `suppress`, `decision`, and `followup` as follow-ups in the pull request body
or the revise comment. `stage:review` posts one review and performs no intent; it screens its
reports' intents for the record. Every `agent/report` carries the dropped intents with their
reasons.

## Text that leaves the machine

`summary`, `blockers`, intent bodies, and the text in results (finding titles, reasoning,
reproductions, and suggestions; risk reasons; refutation reasons; upstream readings; repair causes; triage rationales and
reproductions)
can end up on GitHub. Code renders them in two steps:

1. **Per field**, before a stage composes anything: `renderReport` in `@tolva/core` shapes every
   model-written field with `agentText` for its kind of field. It removes HTML comments (so a model
   cannot forge tolva's markers), keeps titles and one-line fields on one line with table pipes
   escaped, and truncates to the field limit: summary 1,200, title 200, line 500, paragraph 4,000.
   A suggestion is code: only tolva's markers are removed from it, other comments stay, and one
   longer than 4,000 is dropped rather than cut, since a cut suggestion is wrong code.
   Stages read only the rendered report; the run log keeps the report as it came.
2. **Per write**, in the [writer](../structure/writes.md#outbound-text): the whole body goes through
   `outboundText` once more (comments, `@mentions` into code spans, the body limit; code blocks and
   inline code are left as written), and the writer adds tolva's own marker. Mentions are handled
   only here, so a mention is never wrapped twice.

Text tolva wrote is never read back as an instruction or a person's answer
([issues](../structure/issues.md#rules)).

## Recording

Every task and report is stored in the [run log](../structure/run-log.md) as `agent/task` and `agent/report`
events with the stage, the subject, and the outcome of the checks that followed. Each call
(`runTask` returns the task's record with its outcome) is one `agent/task`: the task without its
prompt and attachment text (`id`, `kind`, `mode`, repository, head, base, goal, files, constraints,
budget, rounds, session, the digest and size of the instructions and each attachment, and in
`layers` the name, digest, and size of each non-empty prompt layer), how the
call ended (the report's status or `failed` with the reason), and for edit replies the `checks` that
followed. `agent/report` carries the full reports behind a stage outcome in `reports` (a review,
then its refutations) and the ids of its tasks in `tasks`, so a failed call with no report is linked
too. That record is the audit trail, the cost report, and the input for learning: `declined`
reports feed suppression proposals and `blocked` ones feed decisions.

## Versioning

`schema` names the contract version and each task kind's result schema carries its own version as the
title of its JSON Schema, such as `tolva.agent-result.review/v1`.
Additions that old readers can ignore stay within a version; anything else is a new version, and
adapters translate between versions so runners and stages can move separately. The JSON Schemas ship
in `@tolva/plugin` (`agentSchemas`, with the TypeScript types), so an external runner can implement
the contract without depending on tolva. The plugin stays free of runtime dependencies: its
`agent-schemas.json` is generated from core's zod schemas with `pnpm generate:agent-schemas`, a test
fails when it is out of date, and a compile-time check keeps the zod schemas and the plugin types
identical.
