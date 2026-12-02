# Choosing methods

Running every method on every change wastes time and money; running too few lets risky changes
through. Verify chooses methods per change from facts about it, then policy can require more.

## Change facts

Collected deterministically from the diff and metadata:

| Fact              | Examples                                                                           |
| ----------------- | ---------------------------------------------------------------------------------- |
| Origin            | build, improve, dependency, human                                                  |
| Size              | Lines and files changed                                                            |
| Areas             | Paths matched to areas in `.tolva/config.yml`: UI, API, data, infrastructure, docs |
| Contracts touched | Public API, schemas, migrations, configuration defaults                            |
| Dependencies      | Added, removed, or upgraded packages, and the semver jump                          |
| Coverage          | Whether the changed lines are covered by existing tests                            |

The model risk assessment adds a qualitative risk level and the parts it considers riskiest.

## Default selection

| Change                          | Static                      | Runtime                              | Model                                     |
| ------------------------------- | --------------------------- | ------------------------------------ | ----------------------------------------- |
| Docs only                       | Format, links               | —                                    | —                                         |
| Improve, unused code            | All                         | Smoke run                            | —                                         |
| Improve, tests                  | All, with mutation          | —                                    | Test adequacy                             |
| Improve, refactoring            | All                         | Differential testing                 | Intent conformance                        |
| Dependency, patch or minor      | All, with dependency review | Smoke run                            | —                                         |
| Dependency, major               | All, with dependency review | Smoke run, differential testing      | Code review of the migration              |
| Build                           | All                         | Behavior verification, visual for UI | Review, intent, acceptance, test adequacy |
| Human, external                 | All                         | Behavior verification                | Review, intent                            |
| Touches contracts or migrations | Contract methods            | Preview deploy when available        | Review                                    |

## Policy

Repositories extend or tighten the defaults in `.tolva/config.yml` on the base branch. Runtime
methods run for the origins a method lists, on every change of theirs
([selection by origin](runtime.md#selection-by-origin)); the diff budget per origin bounds the
changed lines of product code; and [verdict](../../interfaces/verdicts.md) rules decide what each
finding does:

```yaml
verify:
  runtime:
    smoke:
      origins: [dependency, human] # every change of these origins
      checks:
        - { name: cli help, run: node bin/cli.js --help }
  budget:
    improve: 300 # changed lines of product code; null removes the limit
verdicts:
  - match: { area: payments }
    effect: decide
```

## Escalation to a person

A person is required when policy says so, when the risk assessment is high and the change alters
behavior, or when methods disagree (for example, tests pass but behavior verification fails).
The report then says exactly what the person must decide.
