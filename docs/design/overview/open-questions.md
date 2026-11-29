# Open questions

| Question                                               | Options                                                                       | Leaning                                                         |
| ------------------------------------------------------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Where does change state live?                          | Pull request labels and comment; local database; both                         | Pull request as source of truth, database as cache and log      |
| Which forges?                                          | GitHub only; GitHub and GitLab                                                | GitHub only, behind the `forge` interface                       |
| Agent sandboxing                                       | Worktree only; container per run                                              | Worktree first, container as an option                          |
| How is behavior verification described per repository? | Agent investigates every time; recorded in `.tolva/config.yml` by `repo:init` | Recorded by `repo:init`, refreshed by `repo:init --update`      |
| What does the run log store?                           | Decisions only; full agent transcripts                                        | Decisions and verdicts; transcripts by reference with retention |
| How does Build implement an approved spec?             | One agent per planned issue; one agent per spec                               | Undecided                                                       |

## Decided

| Question                            | Decision                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Implementation language             | TypeScript                                                                                             |
| License                             | ISC                                                                                                    |
| How Improve and Verify are extended | Modules: built-in packages, npm `tolva-module-*`, and repository-local rules                           |
| Where indicator history lives       | `indicators.jsonl` on the orphan branch `tolva/history`, shared by CI and local runs                   |
| Feature file format                 | One Markdown file per feature under `.tolva/features`, with `id` and `status` frontmatter              |
| How claims are linked to evidence   | Tests carry a `@feature <id>` annotation in their name or a comment                                    |
| Where Build discussions happen      | Issue comments, with the running summary in the issue body ([issues](../structure/issues.md))          |
| How models are used                 | Judgment calls and bounded edits; code performs every write ([LLM boundaries](../structure/llm.md))    |
| How reconcile loops decide          | A pure function over a snapshot, applied with compare-and-set ([reconcile](../structure/reconcile.md)) |
