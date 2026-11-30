# M5 Daemon and web

Run tolva continuously across many repositories, keep a history, show it, and add the runtime
verification methods that need a long-running process.

## Tasks

### Daemon

- [x] All loops from [architecture.md](../design/structure/architecture.md) with per-repository
      serialization and a global job limit
- [x] Graceful drain on stop (the running command finishes), recovery of in-flight work on start
      (stale worktrees removed; stage state comes from GitHub)
- [x] systemd unit and health endpoint
- [ ] Container image (needs the agents' logins inside it)
- [x] Notifications for decisions the owner must make (webhook and Slack notifiers, daily digest,
      quiet hours; [decisions](../design/interfaces/decisions.md#notifications))

### Run log

- [x] SQLite store (`node:sqlite`) of every daemon command with its envelope, which carries the
      verdicts, effects, and agent usage; overrides wait for the web UI
- [ ] State rebuild from GitHub when the store is lost
- [x] `operate:log`

### Web

- [ ] Repositories, open changes by stage, signals, pending decisions, run log (`operate:serve`
      shows pending decisions, pull requests by their latest command, and the run log; the rest
      waits)
- [x] Owner actions: approve, choose an approach, park; implemented as CLI operations (the web UI
      lists `operate:decisions` and answers through `stage:decide` as the person, behind a
      per-process token, an Origin check, and a loopback Host check)
- [x] Per-module and per-origin merge, revert, and override rates for trust decisions
      (`operate:rates`, the web UI's rates table)
- [x] Indicator charts with high-water marks, drawdown, and trend; features by status
      (`operate:indicators` and `operate:features`, charted and tabled in the web UI)
- [ ] Learning from verdict overrides and review dismissals; deterministic, agent, and person shares

### Runtime verification

- [ ] App setup recorded by `tolva init` (agent investigation) and refreshed by `init --update`
- [ ] Behavior verification, differential testing, smoke runs
      ([runtime.md](../design/stages/verify/runtime.md))
- [ ] Differential testing as the Improve behavior guard

### Integrations

- [x] Adapters that read external components behind stage contracts
      ([integrations.md](../design/interfaces/integrations.md)), starting with external reviewers such as
      CodeRabbit for `tolva/review`, confirmed against their real output first
- [x] Optional refutation of external review findings (`review.refuteExternal`)
- [ ] Copilot code review and Greptile adapters (written from public formats; confirm on real pull
      requests)

## Exit criteria

- tolva runs unattended for two weeks on every repository the factory covers today.
- Losing the database loses history only; the next pass rebuilds current state from GitHub.
- Behavior verification catches a deliberately broken change that static methods pass.

## Out of scope

Build (M6), multi-user access, hosted deployment.
