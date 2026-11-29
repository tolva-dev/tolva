# tolva design

tolva keeps software repositories moving with as little human attention as possible. It finds work
deterministically, does it with deterministic tools first and coding agents only for what is left,
verifies and lands every pull request through one gate, whoever opened it.

## Principles

1. **Deterministic first, agents for the residue.** Anything a script can detect, fix, or verify is
   done by a script. An agent is called only when judgment or open-ended code changes are needed,
   and its output is verified by the same deterministic checks.
2. **Models propose, code acts.** A model call is a bounded step with typed output. It never picks
   its own work, drives the repository history, or writes to GitHub; commits, pull requests, issues,
   reviews, and merges are performed by code from the intents it returns
   ([LLM boundaries](system/llm.md)).
3. **Signals, not ticks.** Work starts because a check found something, never because a timer
   fired and an agent was asked to look around.
4. **Explicit evidence.** Every task, pull request, and decision carries the signal that caused it
   and the verdict that justified it, so a human can audit any step.
5. **Verification is the core.** Whoever writes a change never grades it. Every pull request, from
   tolva, Dependabot, Renovate, or a person, passes the same Verify stage and leaves through the
   same Land stage under the same policy.
6. **Local first, CI as a contract.** Judgment and agents run on the owner's machine. CI runs
   deterministic jobs and publishes machine-readable artifacts in standard formats.
7. **The CLI is the product.** The daemon schedules CLI operations and the web UI shows their
   state. Nothing is possible only through the daemon.
8. **Trust is declared and earned.** Each kind of work has an explicit trust level, raised only
   when its recorded merge and revert rates justify it.
9. **People own the what, machines own the how.** The owner decides the purpose and the features;
   tolva owns the evidence, the measurements, and the code. People review feature changes, not diffs.
10. **Trending up beats perfect.** Quality indicators are proxies; a dip is fine while the trend
    holds, and the purpose decides how much dip each quality can take.

## Documents

| Document                     | Contents                                                 |
| ---------------------------- | -------------------------------------------------------- |
| [concepts.md](concepts.md)   | Signal, Task, Change, Verdict, Policy, trust levels      |
| [prior-art.md](prior-art.md) | Similar projects, what tolva borrows, and how it differs |

### Model

| Document                               | Contents                                                   |
| -------------------------------------- | ---------------------------------------------------------- |
| [model/](model/README.md)              | What a repository should be: purpose, features, quality    |
| [model/purpose.md](model/purpose.md)   | Why the product exists and which qualities matter          |
| [model/features.md](model/features.md) | Features, acceptance claims, evidence, and their lifecycle |
| [model/quality.md](model/quality.md)   | Quality aspects and indicators with drawdown and trend     |
| [model/learning.md](model/learning.md) | Compiling human decisions into the model                   |
| [open-questions.md](open-questions.md) | Decisions not made yet                                     |

### Stages

| Document                                                 | Contents                                                             |
| -------------------------------------------------------- | -------------------------------------------------------------------- |
| [stages/](stages/README.md)                              | Why work is split into Build, Improve, Verify, and Land              |
| [stages/build.md](stages/build.md)                       | Build: new features, from an idea through planning rounds to a spec  |
| [stages/improve/](stages/improve/README.md)              | Improve: behavior-preserving changes that start from signals         |
| [stages/improve/catalog.md](stages/improve/catalog.md)   | Modules by concern: hygiene, tests, metrics, licenses, security, ... |
| [stages/verify/](stages/verify/README.md)                | Verify: judging any pull request head, with evidence                 |
| [stages/verify/static.md](stages/verify/static.md)       | Static methods run in PR CI                                          |
| [stages/verify/runtime.md](stages/verify/runtime.md)     | Runtime methods: behavior, differential, visual, smoke               |
| [stages/verify/model.md](stages/verify/model.md)         | Model methods: review, intent, acceptance, test adequacy             |
| [stages/verify/selection.md](stages/verify/selection.md) | Choosing methods per change                                          |
| [stages/verify/report.md](stages/verify/report.md)       | The report a person reads                                            |
| [stages/land.md](stages/land.md)                         | Land: keeping verified changes mergeable and merging them serially   |

### System

| Document                                             | Contents                                                                   |
| ---------------------------------------------------- | -------------------------------------------------------------------------- |
| [system/architecture.md](system/architecture.md)     | Packages, daemon, web server, execution and state                          |
| [system/llm.md](system/llm.md)                       | Judgment calls and bounded edits; models propose, code writes              |
| [system/agent-contract.md](system/agent-contract.md) | Task and report: the interface to every model runner                       |
| [system/verdicts.md](system/verdicts.md)             | Findings, effects, and verdicts shared by Verify, review, and Land         |
| [system/decisions.md](system/decisions.md)           | Questions only people answer: topics, `/tolva` commands, resolution        |
| [system/reconcile.md](system/reconcile.md)           | Snapshot, pure decide, compare-and-set apply                               |
| [system/scheduler.md](system/scheduler.md)           | Work items, priority tiers, concurrency limits, merge train, bounded rank  |
| [system/writes.md](system/writes.md)                 | One writer for every outbound write: identity, hold, limits, dry run       |
| [system/run-log.md](system/run-log.md)               | Typed run log events, retention, and the id and fingerprint convention     |
| [system/issues.md](system/issues.md)                 | Issues as intake, Build discussion, decisions, and a ledger                |
| [system/cli/](system/cli/README.md)                  | Command naming, aliases, effect scopes, output envelope, exit codes        |
| [system/cli/quality.md](system/cli/quality.md)       | `quality:check` and `quality:fix` in detail                                |
| [system/cli/stage.md](system/cli/stage.md)           | `stage:*` commands and their results                                       |
| [system/modules.md](system/modules.md)               | Modules and rules: the unit of extension for Improve and Verify            |
| [system/ci-contract.md](system/ci-contract.md)       | What CI must publish for tolva to read                                     |
| [system/integrations.md](system/integrations.md)     | External components behind stage contracts, such as CodeRabbit for reviews |
| [system/providers.md](system/providers.md)           | Registries for forges, CI, agents, reviewers, bots, ecosystems, reports    |
