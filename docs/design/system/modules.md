# Modules

A module is the unit of extension. It packages the deterministic knowledge about one concern, such
as licenses, unused code, or code metrics, as a set of rules. tolva's core knows nothing about any
concern; everything Improve detects and much of what Verify checks comes from modules.

## Module, rule, signal

```
module  license          one concern, one package, its own config
  rule  license/incompatible-dependency
  rule  license/missing-file
    signal  { rule, target: "pkg:npm/foo@1.2.0", value: { license: "GPL-3.0" }, fingerprint }
```

## Contract

```ts
interface Module {
  id: string;                                  // "license"
  configSchema: Schema;                        // validated section in .tolva/config.yml
  requires: Requirement[];                     // tools, CI artifacts, or ecosystems it needs
  appliesTo(facts: RepoFacts): boolean;        // e.g. only repositories with a manifest
  rules: Rule[];
}

interface Rule {
  id: string;                                  // "license/incompatible-dependency"
  severity: "low" | "medium" | "high";
  detect(ctx: Context): Promise<Signal[]>;
  fix?(ctx: Context, signal: Signal): Promise<FixResult>;     // deterministic fix
  agentFix?: AgentBrief;                                       // brief for the residue
  verify?(ctx: Context, signal: Signal): Promise<Verdict>;    // defaults to re-running detect
  group?: (signal: Signal) => string;                          // signals with one key share a PR
}
```

`fixable` on each signal follows from the rule: `deterministic` when `fix` covers it, `agent` when
only `agentFix` does, `none` when it is report-only.

## One rule, two uses

| Used by | Question | Scope |
| --- | --- | --- |
| Verify | Did this change introduce a new violation, or breach an indicator? | Signals on changed lines or added packages, compared with base |
| Improve | Which existing violations should be fixed next? | All signals in the repository |

A module written once both blocks regressions and burns down existing debt.

## Measurements

A module can also measure an [indicator](../model/quality.md): a rule that counts violations, or a
metric such as coverage or complexity. The indicator's high-water mark, drawdown tolerance, and
trend are handled by tolva, not by the module, so a repository with years of debt can adopt a module
on day one without a wall of failures. Each module declares which quality aspect its indicators
belong to.

## Requirements

A module declares what it needs: a tool on the path, a CI artifact, an ecosystem. When something is
missing, the module is not silently skipped: it reports a conformance signal, which Improve can fix
by adding the tool or the CI job.

## Agent briefs

When a rule needs an agent, the brief is narrow: the signal, the files involved, the constraints
(behavior guard, size limit), and the verify command the result must pass. The agent is never asked
to find work.

## Distribution

- Built-in modules live in `packages/modules/<id>` and are enabled by `tolva init` when they apply.
- Third-party modules are npm packages named `tolva-module-<id>` or `@scope/tolva-module-<id>`,
  listed in `.tolva/config.yml`, implementing the same contract.
- Repository-local rules can live in `.tolva/rules/` for checks only one codebase cares about.

The available modules are listed in [catalog.md](../stages/improve/catalog.md).
