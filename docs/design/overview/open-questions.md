# Open questions

The one list of design questions not settled yet. A question moves to [Decided](#decided) with the
pull request that settles it, and the design document it concerns is updated in the same pull
request.

| Area      | Question                                                                                             | Options                                                                                                                                                  | Leaning                                   |
| --------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Forge     | Which forges?                                                                                        | GitHub only; GitHub and GitLab                                                                                                                           | GitHub only, behind the `forge` interface |
| Forge     | Should `Forge` be split? Issues, labels, and the hold switch may not map one to one on another forge | One interface of about forty methods; smaller interfaces per concern                                                                                     | Decided with the second forge, not before |
| Agents    | Agent sandboxing                                                                                     | Worktree only; container per run                                                                                                                         | Worktree first, container as an option    |
| Build     | Do acceptance criteria become required verdicts in Verify automatically?                             | Always; per spec; never                                                                                                                                  | Undecided                                 |
| Review    | Should external reviewers' findings be refuted by default?                                           | Opt-in through `review.refuteExternal`; on by default                                                                                                    | Undecided                                 |
| Review    | Do the Copilot code review and Greptile adapters match real pull requests?                           | Bot logins, completion markers, and severities as written from public formats; adjusted after real pull requests                                         | Confirm on real pull requests             |
| Run log   | Should `review/finding` fingerprints drop the title?                                                 | Path and title; path and line range                                                                                                                      | Undecided                                 |
| Run log   | How are the logs of several machines combined?                                                       | One log per machine; merged by ULID                                                                                                                      | Undecided; ULIDs keep merging possible    |
| Scheduler | Should the train use the forge's merge queue where a repository enables it?                          | tolva's own train; the forge's merge queue                                                                                                               | Undecided                                 |
| Writes    | Should plain `comment` stay?                                                                         | Keep `comment`; fold revise's per-pass notes into one summary comment per pull request, leaving `answer` as the only write that adds a comment each time | Undecided                                 |
| Config    | `revise.attempts` and `recipes.<workType>.attempts` share a name                                     | Keep both; rename `revise.attempts` (it caps revise passes per pull request, not attempts of one task)                                                   | Undecided                                 |
| Plugins   | `ciRecipes` on an ecosystem names CI steps with the word work recipes use                            | Keep the identifier; rename it in the plugin contract                                                                                                    | Undecided                                 |

## Decided

| Question                                              | Decision                                                                                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Implementation language                               | TypeScript                                                                                                                      |
| License                                               | ISC                                                                                                                             |
| How Improve and Verify are extended                   | [Plugins](../interfaces/modules.md#plugins): built-in and `tolva-plugin-*` packages, plus pattern rules in `.tolva/config.yml`  |
| Where indicator history lives                         | `indicators.jsonl` on the orphan branch `tolva/history`, shared by CI and local runs                                            |
| Feature file format                                   | One Markdown file per feature under `.tolva/features`, with `id` and `status` frontmatter                                       |
| How claims are linked to evidence                     | Tests carry a `@feature <id>` annotation in their name or a comment                                                             |
| Where Build discussions happen                        | Issue comments, with the running summary in the issue body ([issues](../structure/issues.md))                                   |
| How Build implements an approved spec                 | One agent per planned issue ([Build](../stages/build/README.md))                                                                |
| How models are used                                   | Judgment calls and bounded edits; code performs every write ([LLM boundaries](../structure/llm.md))                             |
| How reconcile loops decide                            | A pure function over a snapshot, applied with compare-and-set ([reconcile](../structure/reconcile.md))                          |
| Where change state lives                              | The pull request is the source of truth; the local database is a cache and a log ([architecture](../structure/architecture.md)) |
| How behavior verification is described per repository | Recorded in `.tolva/config.yml` by `repo:init`, refreshed by `repo:init --update` ([runtime](../stages/verify/runtime.md))      |
| What the run log stores                               | Typed events, report text, decisions, and verdicts; prompts and transcripts are not stored ([run log](../structure/run-log.md)) |
