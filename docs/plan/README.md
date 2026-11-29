# Implementation plan

How tolva gets from the [design](../design/README.md) to a working tool. The plan is ordered so that
every milestone is useful on its own and tolva runs on real repositories as early as possible.

## Approach

- **Vertical slices.** Each milestone ships commands a person can run, not internal layers waiting
  for a later milestone to become usable.
- **Gate before producers.** Verify and Land come before Improve and Build, as the design asks:
  they pay off on Dependabot, Renovate, and human pull requests from day one.
- **Dogfood early.** tolva verifies and lands its own pull requests from M2 on, then the owner's
  repositories, replacing the factory one capability at a time ([migration.md](migration.md)).
- **CLI first.** Every capability is a command before the daemon schedules it or the web UI shows it.

## Milestones

| Milestone                             | Delivers                                                            | Usable for                                                   |
| ------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------ |
| [M0 Foundation](m0-foundation.md)     | Monorepo, tooling, CI, npm name, core types                         | Contributors                                                 |
| [M1 Check](m1-check.md)               | Module runtime, first modules, `check`, `init` (deterministic part) | Running checks locally and in CI                             |
| [M2 Verify](m2-verify.md)             | Static and model methods, report, `verify`                          | Reports on any pull request                                  |
| [M3 Land](m3-land.md)                 | Policy, `land`, `revise`, minimal reconcile loop                    | Merging verified Dependabot, Renovate, and own pull requests |
| [M4 Improve](m4-improve.md)           | Signal pipeline, fixes, indicator-driven selection, `improve`       | Unattended behavior-preserving pull requests                 |
| [M5 Daemon and web](m5-daemon-web.md) | Full daemon, run log, web UI, runtime methods                       | Running tolva continuously across repositories               |
| [M6 Build](m6-build.md)               | Planning discussions, specs, implementation                         | New features from ideas                                      |

Modules, languages, and external tools are planned across milestones in
[modules-and-tools.md](modules-and-tools.md).

```
M0 ─► M1 ─► M2 ─► M3 ─┬─► M4 ─┐
                      │       ├─► M6
                      └─► M5 ─┘
```

M4 and M5 can proceed in parallel once M3 lands. Runtime verification (behavior, differential) is
in M5 because it needs a long-running process and recorded app setups; M2 ships without it.

## Status

| Milestone | State                                                                                                                                                                                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0        | Done                                                                                                                                                                                                                                                              |
| M1        | Done, including the gate action other repositories use; tool requirements, provider caching, and repository-local rules moved to later milestones                                                                                                                 |
| M2        | Done: Verify with static, transition, feature, patch coverage, and model checks runs on tolva's own pull requests; reviewer independence, finding-to-test conversion, verdict reuse, and labels moved to M3 and M4                                                |
| M3        | Implemented: land rules (origin, update, areas, owner), Land, review and dependency review, review reuse, Revise (bot rebases, pushed fixes and lockfiles, agent repairs), and the daemon; exit criteria wait for real repositories, which need the first release |
| M4        | Implemented: `stage:improve` with deterministic and agent fixes, WIP limit, module budgets, cool-down, and `improve.ignore`; `stage:learn`; opt-in daemon loops; coverage signals and further modules wait, and exit criteria need real repositories              |

## Conventions

- Each milestone is tracked as a GitHub milestone with one issue per task listed in its document.
- A milestone is done when its exit criteria hold on tolva's own repository and at least one other
  repository of the owner.
- Decisions made while implementing go back into the design documents in the same pull request.
- Module priority inside M1 and M4 is decided separately; the plan names slots, not choices.
