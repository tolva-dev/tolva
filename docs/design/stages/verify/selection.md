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

### Status

Runtime methods are selected by origin, Improve rule, and semver jump today: smoke checks run for
`dependency` changes and the `improve` changes of `unused` rules (read from the
`tolva/improve/<rule>` branch), differential checks for the `improve` changes of refactoring rules
(`complexity`, `duplicates`, `metrics`) and dependency majors (the largest jump the dependency update
readers find in the diff, else the one the title names), and either for `human` and `build` only
when `verify.runtime.<method>.origins` lists them, which also runs them for every change of a listed
origin; claim cases run on every change ([runtime](runtime.md#selection-by-origin)). The static and
model columns are not selected per change yet.

## Policy

Repositories and owners extend or tighten the defaults:

```yaml
verify:
  require:
    - match: { areas: [payments] }
      add: [behavior, review, human]
    - match: { origin: improve, rule: 'unused/*' }
      skip: [model]
  budget:
    agentMinutes: 20 # per change; methods beyond it are reported as skipped
```

## Escalation to a person

A person is required when policy says so, when the risk assessment is high and the change alters
behavior, or when methods disagree (for example, tests pass but behavior verification fails).
The report then says exactly what the person must decide.
