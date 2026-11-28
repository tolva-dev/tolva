# Migration from the factory

tolva replaces the owner's private factory. The factory keeps running until tolva covers each of
its capabilities on a repository, then that capability is switched off there.

## Cutover order

| After | tolva takes over                    | Factory works switched off                                                          |
| ----- | ----------------------------------- | ----------------------------------------------------------------------------------- |
| M2    | Reports on pull requests            | Review parts of `advance-pull-request`                                              |
| M3    | Merging and repairing pull requests | `land`, `rebase-dependabot`, `repair-dependabot`, `revise-pull-request`, `local-ci` |
| M4    | Improvement pull requests           | `improve-*`, `explore-*`, `observe-security`, `observe-ci`                          |
| M5    | Continuous operation and the UI     | The factory daemon and web UI                                                       |
| M6    | Feature work                        | `propose`, `split-issue`, `advance-issue`, `implement`                              |

Repositories move one at a time, starting with tolva itself, then low-risk repositories, then the
rest. A repository is never served by both for the same capability.

## What to reuse

Code is not copied wholesale; the factory's lessons are. Useful starting points:

| Factory                                                                          | For                                    |
| -------------------------------------------------------------------------------- | -------------------------------------- |
| `packages/daemon/src/agents` (Claude and Codex runners, streaming, OOM handling) | `agents`                               |
| `packages/daemon/src/github` (queries, timelines, snapshots)                     | `forge`                                |
| `packages/daemon/src/workspace` (worktrees, commits, push repair)                | `agents` and Land                      |
| `packages/daemon/src/handlers/land.ts`, `dependabot.ts`                          | Land and Revise                        |
| `packages/daemon/src/handlers/local-ci`                                          | A CI fallback runner, if still needed  |
| `definitions/prompts/knowledge/*-standard.md`                                    | Rules for conformance and docs modules |
| `packages/web`                                                                   | Ideas for the web UI                   |

## Operational lessons to carry over

- Merges in one repository must be serial, or lockfiles corrupt.
- Verdicts and merges must use the exact head that was tested; other workers may push meanwhile.
- Force pushes may be blocked; use replacement branches.
- Deep state in one JSON file outgrows storage APIs; use a database for history.
