# Classification

Every work gets one work type, decided deterministically wherever code can tell, recorded, and
overridable by a person. `classifyWork` (`runtime/recipes/classify.ts`) takes the work's profile
and the work types the caller can do (those with exactly one recipe whose agent steps the caller
binds), and returns the first of:

| Source     | What decides                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `override` | The latest `/tolva type <work-type>` answer on the work's issue or pull request ([`work-type` decision](../interfaces/decisions.md#topics))             |
| `rule`     | The work types' rules over the profile: the highest priority that matches; one type, or it is ambiguous                                                 |
| `plan`     | The work type its plan gave it (a `plan-spec` item's `workType`; for a Build pull request, its planned issue's last type)                               |
| `judgment` | One bounded `classify-work` call among the candidates (the ambiguous types, else all), for free text only                                               |
| `default`  | The caller's fallback, which keeps what it did before classification: Build's `feature-slice`; a pull request not from Build has none and stays untyped |

- **Rules are contributed.** A work type carries its own `rules`, pure predicates over the
  profile: the origin (`build`, `improve`, `dependency`, `human`), the Improve rule, a dependency's
  jump, the labels, and the kind of each file the work names or changes (`test` by the ecosystems'
  test patterns, `docs`, `code`). A rule that throws matches nothing. The built-in rules type an
  issue labeled `bug` (`type: bug`, `kind/bug`, `…:bug`) as `bug-fix`, one labeled `refactor` as
  `refactor`, Improve's work on a rule as `signal-fix`, and an update bot's pull request (origin
  `dependency`, with the dependency and jump in its profile) as `dependency-update`, at a higher
  priority than the labels; `feature-slice` has none, since it is Build's fallback.
- **The model is bounded.** `classify-work` sees only the work's text and the candidate ids and
  summaries, its answer counts only when it names a candidate, and a result is reused for the same
  issue text rather than asked again. It runs only when nothing deterministic decided and the work
  is free text, never on a work whose rules or plan typed it.
- **Recorded as a fact.** Each classification is a `work/classified` event (type, source, reason,
  recipe) on the work's issue, bound to its text (on a [pull request](#pull-requests), to its
  head), and the pull request body says the type, why, and how to change it. A person's answer is a decision fact like any other: its `decision/answered`
  events are recorded, and it wins over every rule from the next implementation on.
- **Classified, then configured.** The work type selects the recipe (`recipeFor`) and its
  [settings](configuration.md) (`typeSettings`): the work-type prompt layer is the work type's own
  `guidance` followed by the configured one, each agent step runs on the agent its task kind names
  there, and `diffLines` lowers the item's diff budget.

`stage:build --implement` classifies every planned issue it takes up from its labels, the files its
text names, its plan's type, and its text. Improve keeps choosing `improve-fix` by id: its work is
always `signal-fix`.

## Pull requests

`stage:verify` and `stage:review` classify every pull request they judge with the same pipeline
(`commands/stage/verify/work-type/`), over the work types that have exactly one recipe:

- **Profile** (`pullProfile`): the [origin](../stages/verify/README.md) (`human`, `build`,
  `improve`, `dependency`), the Improve rule its `tolva/improve/<rule>` branch names, the dependency
  of the largest jump and the jump (`selectionChange` in `verify/selection-change.ts`: `major`,
  `minor`, `patch`, else `other`), its labels, and the kind of every changed file. Only a person's
  pull request carries its title and body as free text.
- **Override**: the latest `/tolva type <work-type>` answer on the pull request (the `work-type`
  decision with subject `pull`); its `decision/answered` events are recorded when it has any, and a
  `/tolva type` comment is not listed among the verdict's answers that did not count.
- **Plan**: a Build pull request carries the type Build ran it as: the work-type marker
  (`<!-- tolva:work-type <id> -->`, `outbound/work-type-marker.ts`) the writer renders into the
  body it opens (Build passes the type as the `pull-open` write's `workType`), so CI, which has no
  local run log, reads it too. Without a marker (an older pull request) it is the type the planned
  issue (`Implements #N`) was last classified as; with neither, `feature-slice`. Like the Improve
  marker, it is read only on a pull request from tolva's own Build branches, and only the writer
  can put it there: the writer removes every tolva marker from the text it is given.
- **Judgment**: one `classify-work` call (stage `pull-classify`) only for a person's pull request
  that no answer or rule typed, only where a model may run (never under `--ci`, and in Review only
  when the review itself calls a model), only when the repository or owner config has a `recipes`
  entry (`configuresTypes`; without one no setting depends on the type, so an unlabeled person's
  pull request costs no call), and reused for the same title and body: the `work/classified` event
  carries the `digest` of the text it judged.
- **Recorded once per head**: `work/classified` on the pull request, bound to its head; a later run
  on the same head with the same type and source records nothing new.

The type then configures the judgment calls ([configuration](configuration.md)):

| Stage          | What the type's settings change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stage:review` | `attempts.review` (else `attempts.refute`) as a `panel` makes the review a [panel](attempts.md) of its members; `agents.review` (or `agents.dependency-review`) picks the reviewer and `agents.refute` the refuter; guidance is the `review`, `dependency-review`, and `refute` tasks' work-type layer; `budget.costUsd` caps each call; `budget` bounds the panel's extra rounds, and `budget.calls` a single review's calls too (the review, then at most `calls - 1` refutations; findings past it stay unverified) |
| `stage:verify` | `agents.judge-case` picks the agent that judges claim cases; guidance is their work-type layer; `budget.costUsd` caps each call                                                                                                                                                                                                                                                                                                                                                                                        |

Both reports say the type, why, and that `/tolva type <work-type>` on the pull request changes it
(or sets one when nothing typed it), in one line under the head.
