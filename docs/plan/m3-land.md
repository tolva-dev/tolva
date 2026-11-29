# M3 Land

Merge verified pull requests safely, and repair external ones that fail. After M3, tolva replaces the
factory's Dependabot handling and merging on the repositories it is enabled for.

## Tasks

### Policy

- [x] Land rules in `.tolva/config.yml` (`land:`): match on origin, update type (from the title),
      author, and labels; the first match decides `merge` or `comment`
- [x] Match on areas (`areas:` in `.tolva/config.yml`; an area matches when it covers every changed
      file)
- [ ] Trust levels (moved to M5, which keeps the run log they rely on)
- [x] Defaults never merge without an explicit rule
- [x] Owner-level land rules, after the repository's

### Land

- [x] State derived from the pull request: verified head, mergeability, base freshness
- [x] Update onto the base with GitHub's update-branch against the expected head; the new head is
      verified again before it can merge
- [x] Regenerate lockfiles instead of merging them (Revise)
- [x] Merge commit of the verified head only (GitHub refuses a moved head); merges stay serial
      because a change merges only when it contains the current base
- [x] No force pushes: bases are brought in by merge, never by rebase
- [x] Escalation: `tolva:needs-human` label and a comment with the reason
- [x] `tolva land <pr>`

### Revise

- [x] Deterministic repairs without pushing: conflicting Dependabot pull requests get
      `@dependabot rebase`, Renovate ones get their rebase box ticked, once per head; Land waits on
      them instead of escalating
- [x] Pushed repairs for origins in `revise.push` (default: tolva's own, `build` and `improve`) on
      same-repository branches: `revise.fix` commands on failing heads, and base merges whose only
      conflicts are lockfiles, regenerated with `revise.lockfile`; other conflicts escalate
- [x] Bounded attempts (`revise.attempts`, default 3), one per head, then `tolva:needs-human`
- [x] Agent repair with write access but no shell: failing `revise.test` output goes to the agent,
      and its change is pushed only when the tests then pass and no assertion was removed; source
      conflicts are resolved by the agent and checked for leftover markers and passing tests
- [ ] Repairs for review findings the owner accepted (needs a way to accept findings)
- [x] `stage:revise <pr>`, also a daemon loop (`review`, `revise`, `land`)

### Minimal loop

- [x] `operate:daemon` over the owner's `repositories`: tolva-owned clones under
      `~/.cache/tolva/clones`, one pass per interval (`--once` for a single pass), `stage:review`
      then `stage:land` for each ready pull request, serial per repository, JSON Lines log, and a
      graceful stop; `--dry-run` is passed on to every command. The gate runs in CI, so the daemon
      does not verify

## Exit criteria

- A week of Dependabot and Renovate pull requests on two repositories is verified and landed by
  tolva with no corrupted lockfile and no merge of an unverified head.
- Every merge and escalation is explained in its pull request.

## Out of scope

Producing new pull requests (M4, M6), web UI and persistent run log (M5).
