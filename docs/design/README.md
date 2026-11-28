# tolva design

tolva keeps software repositories moving with as little human attention as possible. It finds work
deterministically, does it with deterministic tools first and coding agents only for what is left,
and lands every pull request through one gate, whoever opened it.

## Principles

1. **Deterministic first, agents for the residue.** Anything a script can detect, fix, or verify is
   done by a script. An agent is called only when judgment or open-ended code changes are needed,
   and its output is verified by the same deterministic checks.
2. **Signals, not ticks.** Work starts because a check found something, never because a timer
   fired and an agent was asked to look around.
3. **Explicit evidence.** Every task, pull request, and decision carries the signal that caused it
   and the verdict that justified it, so a human can audit any step.
4. **One exit.** Every pull request, from tolva, Dependabot, Renovate, or a person, leaves through
   the same Land stage under the same policy.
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
| [stages.md](stages.md) | Why work is split into Build, Improve, and Land |
| [build.md](build.md) | Build: changes that start from human intent |
| [improve.md](improve.md) | Improve: behavior-preserving changes that start from signals |
| [land.md](land.md) | Land: verifying, updating, reviewing, and merging any pull request |
| [rules.md](rules.md) | Rules: detect, fix, and verify as one unit |
| [cli.md](cli.md) | Command surface and per-repository setup |
| [ci-contract.md](ci-contract.md) | What CI must publish for tolva to read |
| [architecture.md](architecture.md) | Packages, daemon, web server, execution and state |
| [open-questions.md](open-questions.md) | Decisions not made yet |
