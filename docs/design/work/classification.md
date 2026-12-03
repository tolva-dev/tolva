# Classification

Every work gets one work type, decided deterministically wherever code can tell, recorded, and
overridable by a person. The candidates are the work types the caller can do: those with exactly
one recipe, whose agent steps the caller can bind. The first source that names a candidate decides:

| Source     | What decides                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `override` | The latest `/tolva type <work-type>` answer on the work's issue or pull request ([`work-type` decision](../interfaces/decisions.md#topics)) |
| `rule`     | The work types' rules over the work's profile: the highest priority that matches; one type, or it is ambiguous                              |
| `plan`     | The work type its plan gave it: a planned item's `workType`, or for a Build pull request the type Build ran it as                           |
| `judgment` | One bounded `classify-work` task among the candidates (the ambiguous types, else all), for free text only                                   |
| `default`  | The caller's fallback: `feature-slice` for Build's work; a pull request not from Build has none and stays untyped                           |

- **Rules are contributed.** A work type carries its own rules, pure predicates over the work's
  profile: its origin (`build`, `improve`, `revise`, `dependency`, `human`), the Improve rule, the
  dependency an update moves and how far (`major`, `minor`, `patch`, `other`), its labels, the kind
  of each file it names or changes (`test` by the ecosystems' test patterns, `docs`, `code`), and
  its free text. A rule that throws matches nothing. A higher priority wins over a lower one; two
  types matching at the same priority are ambiguous.
- **The model is bounded.** `classify-work` sees only the work's text and the candidates' ids and
  summaries, and its answer counts only when it names a candidate. It runs only when nothing
  deterministic decided, the work has free text, and two or more candidates remain; its result is
  reused for the same text rather than asked again. A failed, blocked, or declined call falls
  through to the default.
- **Recorded as a fact.** Each classification is a `work/classified` event (type, source, reason,
  recipe) on the work's subject, bound to its text, or for a pull request to its head. The pull
  request body and the Verify and Review reports say the type, why, and how to change it.
- **A person overrides.** `/tolva type <work-type>` on the issue or pull request is a decision
  answer like any other: its `decision/answered` events are recorded, and it wins over every rule
  from the next run on. A comment tolva wrote never counts as an answer.

The type then selects its recipe and its [settings](configuration.md); the work type's own guidance,
followed by the configured guidance, becomes the work-type [prompt layer](tasks.md#prompt-layers).

## Planned issues

Build classifies every planned issue it takes up. Its profile has origin `build`, the issue's
labels, the files its text names, and its title and body as free text; its plan's type is the
`workType` the `plan-spec` item gave it. The candidates are the types whose recipes Build can bind
(`feature-slice`, `bug-fix`, `refactor` among the built-ins), and the default is `feature-slice`.
Improve does not classify: its work is always `signal-fix`, and it names the `improve-fix` recipe.

## Pull requests

Verify and Review classify every pull request they judge, over every work type with exactly one
recipe. A pull request's type runs no recipe; it picks the settings of the judgment tasks that run
on it ([where settings apply](configuration.md#where-settings-apply)).

- **Profile.** The [origin](../stages/verify/README.md) (`human`, `build`, `improve`,
  `dependency`), the Improve rule its branch names, the dependency with the largest version jump and
  that jump, its labels, and the kind of every changed file. Only a person's pull request carries
  its title and body as free text.
- **Override.** The latest `/tolva type <work-type>` answer on the pull request (the `work-type`
  decision on the pull request); a `/tolva type` comment is not listed among the verdict's answers
  that did not count.
- **Rules.** An update bot's pull request is `dependency-update` by its origin and dependency, at a
  higher priority than any label rule.
- **Plan.** A Build pull request carries the work-type marker (`<!-- tolva:work-type <id> -->`),
  rendered by the writer into the body Build opens, so CI, which has no local run log, reads it too.
  Without a marker it is the type its planned issue was last classified as; with neither,
  `feature-slice`. Like every tolva marker, it is read only on a pull request from tolva's own
  branches, and only the writer can put it there: the writer removes tolva markers from the text it
  is given.
- **Judgment.** One `classify-work` task only for a person's pull request that no answer or rule
  typed, only where a model may run (never in CI, and in Review only when the review itself calls a
  model), and only when the repository or owner config has a `recipes` entry: without one no
  setting depends on the type, so an unlabeled person's pull request costs no call. It is reused for
  the same title and body, since `work/classified` carries the digest of the text it judged.
- **Recorded once per head.** A later run on the same head with the same type and source records
  nothing new.

Both reports say the type, why, and that `/tolva type <work-type>` on the pull request changes it
(or sets one when nothing typed it), in one line under the head.
