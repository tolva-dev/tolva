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
   ([LLM boundaries](structure/llm.md)).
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
8. **Trust is declared and earned.** Policy declares how far tolva may act on each origin and
   Improve rule, through land rules, verdict rules, and the intent policy, and widens it only when
   the recorded merge and revert rates justify it.
9. **People own the what, machines own the how.** The owner decides the purpose and the features;
   tolva owns the evidence, the measurements, and the code. People review feature changes, not diffs.
10. **Trending up beats perfect.** Quality indicators are proxies; a dip is fine while the trend
    holds, and the purpose decides how much dip each quality can take.

## Documents

Abstract at the top, concrete at the leaves ([layout](structure/layout.md)).

- **Overview**
  - [Concepts](overview/concepts.md): signal, task, change, verdict, policy, trust levels
  - [Prior art](overview/prior-art.md): similar projects, what tolva borrows, how it differs
  - [Open questions](overview/open-questions.md): decisions not made yet
- **Model**: what a repository should be ([overview](model/README.md))
  - [Purpose](model/purpose.md): why the product exists and which qualities matter
  - [Features](model/features.md): features, acceptance claims, evidence, lifecycle
  - [Quality](model/quality.md): aspects and indicators with drawdown and trend
  - [Learning](model/learning.md): compiling human decisions into the model
  - [Packages](model/packages.md): packages below the root, measured, recorded, and verified one by one
- **Work**: what a unit of work is and how it runs ([overview](work/README.md))
  - [Classification](work/classification.md): a work type per work, deterministic first
  - [Recipes](work/recipes.md): the steps and gates that do a work type
  - [Tasks](work/tasks.md): task kinds and prompt layers
  - [Attempts](work/attempts.md): retry, best-of-N, panels, and per-work budgets
  - [Evidence](work/evidence.md): evidence and gates
  - [Configuration](work/configuration.md): base-branch policy and settings per work type
- **Stages**: what tolva does ([overview](stages/README.md))
  - [Build](stages/build/README.md): new features, from an idea through planning rounds to a spec
    - [Discussion](stages/build/discussion.md): rounds with the owner, from an idea to an approved spec
    - [Planning](stages/build/planning.md): decomposition of a spec into child work
    - [Implementation](stages/build/implementation.md): planned issues implemented, one agent each
  - [Improve](stages/improve/README.md): behavior-preserving changes that start from signals
    - [Catalog](stages/improve/catalog.md): modules by concern
  - [Verify](stages/verify/README.md): judging any pull request head, with evidence
    - Methods: [static](stages/verify/static.md), [runtime](stages/verify/runtime.md),
      [model](stages/verify/model.md)
    - [Selection](stages/verify/selection.md): choosing methods per change
    - [Trade-off](stages/verify/tradeoff.md): the net change across indicators, offsetting rules, and aspect scores over time
    - [Report](stages/verify/report.md): the comment and review a person reads
  - [Revise](stages/revise.md): fixing pull requests tolva did not produce
  - [Land](stages/land.md): keeping verified changes mergeable and merging them serially
  - [Release](stages/release.md): merged changes to a candidate, verified strictly, released on one approval
- **Structure**: how it is built
  - [Architecture](structure/architecture.md): packages, daemon, web server, execution, state
  - [Layout](structure/layout.md): the source and document trees and their rules
  - [LLM boundaries](structure/llm.md): judgment calls and bounded edits; models propose, code writes
  - [Reconcile](structure/reconcile.md): snapshot, pure decide, compare-and-set apply
  - [Scheduler](structure/scheduler.md): work items, priority, concurrency, merge train
  - [Runner](structure/runner.md): the code that runs a recipe for a stage
  - [Writes](structure/writes.md): one writer for every outbound write
  - [Run log](structure/run-log.md): typed events and the id and fingerprint convention
  - [Issues](structure/issues.md): intake, discussion, decisions, and the ledger
  - [Metrics engine](structure/metrics-engine.md): size and complexity with tree-sitter, hotspots from history, in Rust
- **Interfaces**: what others implement or call
  - [Providers](interfaces/providers.md): forges, CI, agents, reviewers, bots, ecosystems, reports
  - [Modules](interfaces/modules.md): modules and rules, the unit of checks
  - [Recipe contract](interfaces/recipes.md): work types, task kinds, and recipes plugins contribute
  - [Agent contract](interfaces/agent-contract.md): task and report for every model runner
  - [Verdicts](interfaces/verdicts.md): findings, effects, and verdicts
  - [Decisions](interfaces/decisions.md): questions only people answer
  - [CI contract](interfaces/ci-contract.md): what CI publishes for tolva to read
  - [Integrations](interfaces/integrations.md): external components behind stage contracts
  - [CLI](interfaces/cli/README.md): naming, effect scopes, output envelope, exit codes
    - [stage](interfaces/cli/stage.md), [quality](interfaces/cli/quality.md),
      [repo](interfaces/cli/repo.md), [feature](interfaces/cli/feature.md),
      [purpose](interfaces/cli/purpose.md), [operate](interfaces/cli/operate.md)
