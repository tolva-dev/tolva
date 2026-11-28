# Land

Land takes any open pull request to merged, or to a person who must decide. It is a reconcile
loop: each pass reads the change's current state, takes at most one step, records it, and stops.

## States

```
open ─► assessing ─► verifying ─► ready ─► merging ─► merged
             │           │  ▲
             │           ▼  │
             │         fixing (bounded attempts)
             │           │
             └───────────┴─────► needs-human
```

## Steps

| Step | Kind | Notes |
| --- | --- | --- |
| Assess | Deterministic | Origin, policy entry, required verdicts, mergeability, base freshness |
| Update | Deterministic | Bring the base in; regenerate lockfiles instead of merging them by hand |
| Resolve conflicts | Script, then agent | Generated files are regenerated; source conflicts go to an agent |
| Verify | Deterministic and agent | CI verdicts, rule checks, behavior verification (`tolva verify`) |
| Review | Agent | Findings as one summary comment; severity decides whether to fix or escalate |
| Fix | Script, then agent | Formatter and lint autofix first; agent for failing tests and review findings |
| Merge | Deterministic | Merge commit, never squash; only the verified head; one merge per repository at a time |
| Escalate | Deterministic | Label, summary of what was tried, and the decision the owner must make |

## Behavior verification

`tolva verify` derives test cases from the diff, runs the application, and checks each case against
the running system. Generating cases needs an agent; executing them and recording results does not.
The verdict lists every case with its result, so a person can rerun any of them.

## Invariants

- **Verdicts are bound to a commit.** A new push invalidates every verdict on the old head.
- **Merges are serial per repository.** Back-to-back merges corrupt lockfiles; the next change is
  updated onto the new base and verified again.
- **Fix attempts are bounded.** After the policy's limit, the change goes to needs-human.
- **Human pull requests are not pushed to** unless policy allows it for that repository.
- **History is never rewritten.** Where force pushes are blocked, a replacement branch and pull
  request supersede the old one.

## Output on the pull request

One status check and one summary comment, updated in place: current state, verdicts with links,
what tolva did, and what it is waiting for.
