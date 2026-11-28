# Open questions

| Question                                               | Options                                                                       | Leaning                                                         |
| ------------------------------------------------------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Where does change state live?                          | Pull request labels and comment; local database; both                         | Pull request as source of truth, database as cache and log      |
| Which forges?                                          | GitHub only; GitHub and GitLab                                                | GitHub only, behind the `forge` interface                       |
| Agent sandboxing                                       | Worktree only; container per run                                              | Worktree first, container as an option                          |
| How is behavior verification described per repository? | Agent investigates every time; recorded in `.tolva/config.yml` by `repo:init` | Recorded by `repo:init`, refreshed by `repo:init --update`      |
| What does the run log store?                           | Decisions only; full agent transcripts                                        | Decisions and verdicts; transcripts by reference with retention |
| Where do Build discussions happen?                     | Issue comments; web UI; chat; mirrored                                        | Undecided                                                       |
| How does Build implement an approved spec?             | One agent per planned issue; one agent per spec                               | Undecided                                                       |
| Where does indicator history live?                     | Local database; an orphan branch in the repository; check run outputs         | Orphan branch, so CI and local runs share it                    |
| Feature file format                                    | One Markdown file per feature; one YAML list                                  | One Markdown file per feature                                   |
| How are claims linked to evidence?                     | Annotations in tests; a mapping file; inferred by tolva                       | Undecided                                                       |

## Decided

| Question                            | Decision                                                                     |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| Implementation language             | TypeScript                                                                   |
| License                             | ISC                                                                          |
| How Improve and Verify are extended | Modules: built-in packages, npm `tolva-module-*`, and repository-local rules |
