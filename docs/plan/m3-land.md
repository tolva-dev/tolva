# M3 Land

Merge verified pull requests safely, and repair external ones that fail. After M3, tolva replaces the
factory's Dependabot handling and merging on the repositories it is enabled for.

## Tasks

### Policy

- [ ] Policy evaluation: match on origin, update type, areas, rules; required verdicts; action and
      trust level ([concepts.md](../design/concepts.md))
- [ ] Owner and repository policy layers with defaults that never merge without explicit opt-in

### Land

- [ ] State derived from the pull request: verified head, mergeability, base freshness
- [ ] Update onto the base; regenerate lockfiles and generated files instead of merging them
- [ ] Serial merge per repository with a merge commit, only for the verified head
- [ ] Replacement branch and pull request where force pushes are blocked
- [ ] Escalation: label, summary of attempts, and the decision needed
- [ ] `tolva land <pr>`

### Revise

- [ ] Deterministic repairs first: formatter, lint autofix, lockfile regeneration, Dependabot rebase
- [ ] Agent repair for failing tests, source conflicts, and accepted review findings
- [ ] Bounded attempts, then needs-human; respect policy on pushing to an author's branch
- [ ] `stage:revise <pr>`

### Minimal loop

- [ ] `operate:daemon --loops verify,land` polling open pull requests of configured repositories
      and running `stage:verify`, `stage:land`, and `stage:revise` with a global job limit

## Exit criteria

- A week of Dependabot and Renovate pull requests on two repositories is verified and landed by
  tolva with no corrupted lockfile and no merge of an unverified head.
- Every merge and escalation is explained in its pull request.

## Out of scope

Producing new pull requests (M4, M6), web UI and persistent run log (M5).
