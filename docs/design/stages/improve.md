# Improve

Improve makes behavior-preserving changes that a rule asked for. It never picks work by reading
the code and judging what looks valuable; it works off signals.

## Pipeline

```
detect ──► signals ──► select ──► fix ──► self-check ──► pull request ──► Verify ──► Land
(script)    (dedupe,   (WIP,      (script   (re-run
            suppress)  priority)  first,    the rule)
                                  agent
                                  for rest)
```

| Step | Kind | Notes |
| --- | --- | --- |
| Detect | Deterministic | `tolva check` runs every enabled rule and emits signals |
| Dedupe | Deterministic | Drop fingerprints already covered by an open change or task |
| Suppress | Deterministic | Drop fingerprints whose change was closed unmerged within the cool-down |
| Select | Deterministic | Highest-priority signal while below the repository's WIP limit |
| Fix | Script, then agent | Run the rule's deterministic fix; call an agent only if it is `fixable: agent` |
| Self-check | Deterministic | Re-run the rule before opening: the fingerprint must be gone or the value improved |
| Guard | Deterministic | Reject if behavior changed (see below); Verify runs the same guard again |
| Open | Deterministic | One pull request per signal, with before and after in the body |

## Behavior guard

A change is not Improve, and is filed as a Build idea instead, when it:

- changes the expectation of an existing test,
- changes an exported API or CLI interface,
- changes user-visible output or configuration defaults.

## Categories

Ordered by how mechanical their verification is; enable them in this order.

| Category | Signal source | Verified by |
| --- | --- | --- |
| Unused code | knip, vulture, coverage at zero | Build and tests pass; the diff only deletes |
| Tests | Coverage gaps weighted by change frequency | New tests pass, coverage rises, a mutation makes them fail |
| Security | Audit, CodeQL, Semgrep, Dependabot alerts | The alert is gone |
| Conformance | Repository standards as rules (tooling, docs, CI) | The rule passes |
| Refactoring | Complexity and duplication weighted by change frequency | Existing tests pass; only code covered by tests is eligible |
| Performance | Benchmarks and profiles | A benchmark improves beyond noise; needs a benchmark harness first |

Tests come before refactoring: uncovered code yields a test signal, never a refactoring signal.

## Pull request contents

Title as a conventional commit, and a body with the rule, the fingerprint, the signal value before
and after, and the commands that verified it. Closing it unmerged suppresses the fingerprint.
