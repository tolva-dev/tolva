# Improve

Improve makes behavior-preserving changes that a rule asked for. It never picks work by reading
the code and judging what looks valuable; it works off signals that [modules](../../interfaces/modules.md)
emit. The pipeline is fixed and small; what Improve can do grows by adding modules.

## Pipeline

```
modules ──► signals ──► select ──► fix ──► self-check ──► pull request ──► Verify ──► Land
(detect)    (dedupe,    (WIP,      (script   (re-run
            suppress)   budget,    first,    the rule)
                        priority)  agent
                                   for rest)
```

| Step       | Kind               | Notes                                                                                                              |
| ---------- | ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Detect     | Deterministic      | `tolva check` runs every enabled module and collects signals                                                       |
| Dedupe     | Deterministic      | Drop fingerprints already covered by an open change or task                                                        |
| Suppress   | Deterministic      | Drop fingerprints whose change was closed unmerged within the cool-down                                            |
| Select     | Deterministic      | Highest-priority signal group within the repository WIP limit and module budgets                                   |
| Fix        | Script, then agent | The rule's deterministic fix (edits, or an ecosystem command such as a dedupe); an agent only for `fixable: agent` |
| Self-check | Deterministic      | Re-run the rule: the fingerprints must be gone or the values improved                                              |
| Guard      | Deterministic      | Reject if behavior changed (see below), by differential checks when declared; Verify runs them again               |
| Open       | Deterministic      | One pull request per signal group, with before and after in the body                                               |

## Selection

Improve keeps [indicators](../../model/quality.md) trending up. Indicators closest to a breach,
weighted by how much the purpose cares about their aspect, come first: Improve buys the dip before
anyone has to be asked.

- **WIP limit** per repository bounds open Improve pull requests in total.
- **Budgets** per module bound how many of them one module may hold, so a noisy module cannot
  starve the others.
- **Grouping** lets a rule put related signals in one pull request (all unused exports in one
  directory, every action pin in one workflow) when one per signal would be noise.
- **Priority** ranks by indicator pressure (closeness to a breach × aspect weight), then rule
  severity, then how often the target changes, then age.

## Behavior guard

A change is not Improve, and is filed as a Build idea instead, when it:

- changes the expectation of an existing test,
- changes an exported API or CLI interface,
- changes user-visible output or configuration defaults.

The [differential checks](../verify/runtime.md#improves-behavior-guard) declared on the base branch
run on base and the fixed head before the pull request opens, by default for refactoring rules
(`complexity`, `duplicates`, `metrics`); a changed output refuses the fix.

## Adoption order

Enable modules in order of how mechanical their verification is: hygiene and conformance first,
then tests, security, and licenses, then metrics and refactoring, then performance. Tests come
before refactoring: uncovered code yields a test signal, never a refactoring signal.

## Pull request contents

Title as a conventional commit, and a body with the module, rule, fingerprints, signal values
before and after, and the commands that verified it. Closing it unmerged suppresses the
fingerprints.

## Documents

- [catalog.md](catalog.md): modules tolva ships or plans, by concern.
