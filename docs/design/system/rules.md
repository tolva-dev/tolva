# Rules

A rule is the unit of deterministic knowledge: how to detect one kind of problem, how to fix it
when a script can, and how to prove it is fixed.

## Shape

```ts
interface Rule {
  id: string;                     // "unused/export", "ci/permissions", "coverage/gap"
  appliesTo(repo: RepoFacts): boolean;
  detect(ctx: Context): Promise<Signal[]>;
  fix?(ctx: Context, signal: Signal): Promise<FixResult>;      // deterministic fix
  agentFix?: AgentBrief;                                        // brief for the residue
  verify(ctx: Context, signal: Signal): Promise<Verdict>;       // defaults to re-running detect
}
```

`fixable` on each signal follows from the rule: `deterministic` when `fix` exists and covers the
signal, `agent` when only `agentFix` does, `none` when the signal is report-only.

## Sources of rules

| Source | Examples |
| --- | --- |
| Wrapped tools | knip, eslint, ruff, clippy, audit, semgrep, jscpd |
| CI artifacts | Coverage from lcov, failures from JUnit, findings from SARIF |
| Repository standards | Lint and format configured; CI runs lint, tests, build; minimal workflow permissions; Dependabot covers every ecosystem; strict type checking; manifest version matches tags; README sections; license present |
| Repository config | Thresholds and exceptions in `.tolva/config.yml` |

Standards are written as rules, not as prose for an agent to compare against. Prose that cannot be
turned into a rule stays in `.tolva/knowledge.md` as context for agents.

## Agent briefs

When a rule needs an agent, the brief is narrow: the signal, the files involved, the constraints
(behavior guard, size limit), and the verify command the result must pass. The agent is never asked
to find work.

## Priority

Signals are ranked by rule severity, then by how often the target changes, then by age. Rules in
a repository are enabled in the category order in [improve.md](../stages/improve.md).
