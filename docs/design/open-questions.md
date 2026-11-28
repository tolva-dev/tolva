# Open questions

| Question | Options | Leaning |
| --- | --- | --- |
| How are rules extended? | Built in only; npm packages loaded from config; both | Built in first, plugin interface kept stable enough to open later |
| Where does change state live? | Pull request labels and comment; local database; both | Pull request as source of truth, database as cache and log |
| Which forges? | GitHub only; GitHub and GitLab | GitHub only, behind the `forge` interface |
| Implementation language | TypeScript; Go; Rust | TypeScript, to reuse the existing factory knowledge |
| License | MIT; Apache-2.0 | Undecided |
| Agent sandboxing | Worktree only; container per run | Worktree first, container as an option |
| How is behavior verification described per repository? | Agent investigates every time; recorded in `.tolva/config.yml` by `init` | Recorded by `init`, refreshed by `init --update` |
| What does the run log store? | Decisions only; full agent transcripts | Decisions and verdicts; transcripts by reference with retention |
| Where do Build discussions happen? | Issue comments; web UI; chat; mirrored | Undecided |
| How does Build implement an approved spec? | One agent per planned issue; one agent per spec | Undecided |
