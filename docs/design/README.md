# tolva design

tolva keeps software repositories moving with as little human attention as possible. It finds work
deterministically, does it with deterministic tools first and coding agents only for what is left,
verifies and lands every pull request through one gate, whoever opened it.

## Principles

1. **Deterministic first, agents for the residue.** Anything a script can detect, fix, or verify is
   done by a script. An agent is called only when judgment or open-ended code changes are needed,
   and its output is verified by the same deterministic checks.
2. **Signals, not ticks.** Work starts because a check found something, never because a timer
   fired and an agent was asked to look around.
3. **Explicit evidence.** Every task, pull request, and decision carries the signal that caused it
   and the verdict that justified it, so a human can audit any step.
4. **Verification is the core.** Whoever writes a change never grades it. Every pull request, from
   tolva, Dependabot, Renovate, or a person, passes the same Verify stage and leaves through the
   same Land stage under the same policy.
5. **Local first, CI as a contract.** Judgment and agents run on the owner's machine. CI runs
   deterministic jobs and publishes machine-readable artifacts in standard formats.
6. **The CLI is the product.** The daemon schedules CLI operations and the web UI shows their
   state. Nothing is possible only through the daemon.
7. **Trust is declared and earned.** Each kind of work has an explicit trust level, raised only
   when its recorded merge and revert rates justify it.

## Documents

| Document | Contents |
| --- | --- |
| [concepts.md](concepts.md) | Signal, Task, Change, Verdict, Policy, trust levels |
| [open-questions.md](open-questions.md) | Decisions not made yet |

### Stages

| Document | Contents |
| --- | --- |
| [stages/](stages/README.md) | Why work is split into Build, Improve, Verify, and Land |
| [stages/build.md](stages/build.md) | Build: new features, from an idea through planning rounds to a spec |
| [stages/improve/](stages/improve/README.md) | Improve: behavior-preserving changes that start from signals |
| [stages/improve/catalog.md](stages/improve/catalog.md) | Modules by concern: hygiene, tests, metrics, licenses, security, ... |
| [stages/verify/](stages/verify/README.md) | Verify: judging any pull request head, with evidence |
| [stages/verify/static.md](stages/verify/static.md) | Static methods run in PR CI |
| [stages/verify/runtime.md](stages/verify/runtime.md) | Runtime methods: behavior, differential, visual, smoke |
| [stages/verify/model.md](stages/verify/model.md) | Model methods: review, intent, acceptance, test adequacy |
| [stages/verify/selection.md](stages/verify/selection.md) | Choosing methods per change |
| [stages/verify/report.md](stages/verify/report.md) | The report a person reads |
| [stages/land.md](stages/land.md) | Land: keeping verified changes mergeable and merging them serially |

### System

| Document | Contents |
| --- | --- |
| [system/architecture.md](system/architecture.md) | Packages, daemon, web server, execution and state |
| [system/cli.md](system/cli.md) | Command surface and per-repository setup |
| [system/modules.md](system/modules.md) | Modules and rules: the unit of extension for Improve and Verify |
| [system/ci-contract.md](system/ci-contract.md) | What CI must publish for tolva to read |
