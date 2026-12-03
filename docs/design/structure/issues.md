# Issues

GitHub issues are where people and tolva meet outside pull requests. tolva uses them in four roles,
each with its own label, and treats them as a [reconcile](reconcile.md) subject like a pull request.

| Role       | Direction      | Label              | What it holds                                                 |
| ---------- | -------------- | ------------------ | ------------------------------------------------------------- |
| Intake     | People → tolva | `tolva:idea`       | A want or a problem, the start of a Build idea                |
| Discussion | Both           | `tolva:discussing` | Build rounds, the decision summary, and the approved spec     |
| Decision   | tolva → people | `tolva:decision`   | A choice tolva cannot make that is not tied to a pull request |
| Ledger     | tolva → people | `tolva:report`     | Report-only signals and planned work, kept current by tolva   |

`tolva:hold` is a fifth label with no role of its own: any open issue carrying it stops writes (see
[reconcile](reconcile.md#hold)).

## Intake

A person opens an issue and labels it `tolva:idea`, or tolva proposes one. A judgment call triages it
against the [purpose](../model/purpose.md): in scope, a non-goal, a duplicate, or a bug report with a
reproduction. Code applies the result as a label and a comment. Triage never starts implementation:
an idea becomes `tolva:discussing` only when the owner says so, because people own the what.

[`repo:triage`](../interfaces/cli/repo.md#repotriage) makes the `triage-idea` call with context code
assembled (the purpose, the features, the other open ideas' titles) and writes the comment, marked
`<!-- tolva:triage -->`, and one of `tolva:triage:in-scope`, `tolva:triage:non-goal`,
`tolva:triage:duplicate`, or `tolva:triage:bug`, which marks the idea triaged. The owner answers with
the `idea` [decision](../interfaces/decisions.md) topic: `/tolva discuss`, `/tolva park`, or
`/tolva drop`, in a comment or with `tolva decide <issue> <verb>`. The next `repo:triage` run applies
the answer through the writer: `discuss` adds `tolva:discussing` (the triage label stays, as the
record of the class), `park` adds `tolva:parked` and leaves the idea open, and `drop` closes it; each
then comments who chose what. A triaged idea asks the decision until it is `tolva:discussing`, so a
parked one can still be discussed or dropped; answers count once written after tolva's latest
comment on the idea, so an answer already applied is never applied again. A discussed idea then
moves on to its [Build discussion](#discussion).

Issues are never a source of Improve work. Improve starts only from signals; a bug report that a rule
could catch is a reason to write that rule.

## Discussion

[Build](../stages/build/README.md) rounds happen in the idea's issue comments. The issue body holds the
running summary (decisions made, questions open, current spec draft), rewritten by tolva each round.
Planning creates one issue per planned pull request, linked from the spec issue and closed by its
pull request.

[`stage:build`](../interfaces/cli/stage.md#stagebuild-idea-alias-build) reads every open
`tolva:discussing` issue that is neither `tolva:parked` nor `tolva:spec-approved`. An idea is due a
round when it never had one, or when someone with write access commented after tolva's latest
comment; others' comments are context only. Code assembles the round's context: the purpose, the
live features, the idea's title and the person's text (the body without the summary), the running
summary so far, the comments since tolva's last one (each marked whether its author may decide),
and the files the idea names that exist on the default branch. A `build-round` call returns the
round's summary, questions with options, decisions recorded, and the spec draft; code writes the
running summary into the body between `tolva:discussion` markers (decisions accumulate across
rounds; the person's text stays as written, and a body edited since it was read stops the round)
and then posts one round comment with the questions and the `spec` decision's commands. Owners
answer in free form or with the [`spec`](../interfaces/decisions.md#topics) decision.

An approved idea (`tolva:spec-approved`) gets one pull request that adds its spec's acceptance
claims to the feature files as `goal`; the idea is labeled `tolva:features-proposed` while it is
open, and `tolva:features-goal` once it merged, with a comment saying planning comes next.

A goal idea (`tolva:features-goal`, not yet `tolva:planned`) is then planned. One `plan-spec` call
sees the approved spec, the goal features with their claims on the default branch, and the files the
discussion names, and returns at most eight items, each a key, a title, a body, the spec's claims it
makes pass, the keys of earlier items it depends on, a work type, and a diff budget. Code refuses a
plan that repeats a key, depends on a later item, names a claim the spec does not have or leaves
one to no item, names an unregistered work type, or budgets over the cap
([decomposition](../stages/build/planning.md#decomposition)), and writes the plan into the
running summary with its digest in the discussion marker (`plan=`), so later runs open the same plan
and an edited one stops planning. Each item becomes one issue labeled `tolva:planned`, fingerprinted
`plan/<idea>/<key>`, whose body holds the item, its work type and diff budget, the claims it must
make pass, its dependencies as issue links, and `Refs #<idea>`; it is closed by the pull request that implements it
(`stage:build --implement`, once the issues it depends on are closed), and a closed
one is never opened again. Issues open in plan order as the writer allows (one new issue per run by
default), the summary's plan lists each with its link, and once all are open the idea is labeled
`tolva:planned` and tolva comments with the list. Until then the [ledger](#ledger) shows the items
still waiting.

## Decision

Escalations about a pull request stay on that pull request. An issue is opened only for decisions
with no pull request to hang them on: an indicator in breach that no rule can fix, a module that
keeps failing, a learned suppression that needs a yes. The body states the options and what tolva
will do by default; the owner answers by comment, as every [decision](../interfaces/decisions.md) is answered.
Its fingerprint is `decision/<topic>/<id>`, so `tolva decide` can tell which options it takes.
[`repo:decisions`](../interfaces/cli/repo.md#repodecisions) asks them and applies the answers.

## Ledger

Signals marked `fixable: none` and work tolva has planned but not opened are listed in one issue per
rule or plan, updated in place and closed when their fingerprints are gone; planned work is a Build
plan's items that have no issue yet. A ledger issue is a
view; the run log and `quality:check` stay the source of truth, so deleting one loses nothing.
[`repo:ledger`](../interfaces/cli/repo.md#repoledger) writes them.

## Rules

- **Fingerprints prevent duplicates.** Every issue tolva opens carries a hidden fingerprint in its
  body (`<!-- tolva:fingerprint <value> -->`); the next pass updates the open issue with that
  fingerprint and its role label instead of opening another.
- **tolva marks its own text.** Bodies and comments tolva writes carry a hidden marker
  (`<!-- tolva:own -->`); any text holding a `<!-- tolva:` marker is never read back as a person's
  answer. Content is rendered as in [text that leaves the machine](../interfaces/agent-contract.md#text-that-leaves-the-machine)
  first, so a model or a commenter cannot forge a marker.
- **Only people with write access steer.** Comments from others are read as context, never as
  approvals, decisions, or instructions; a model treats all issue text as data.
- **Writes go through code.** Models return triage results and drafts; the ledger code opens,
  edits, labels, and closes issues ([LLM boundaries](llm.md)).
- **Quiet by default.** At most one new decision issue per repository per day, and none while one
  is unanswered for the same subject. The shared write path opens at most one new issue per run
  unless a feature asks for more, and defers the rest to a later run.
