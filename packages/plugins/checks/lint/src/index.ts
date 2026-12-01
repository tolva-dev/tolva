import {
  byteEditsFix,
  outputOf,
  signalOf,
  type AnchoredFinding,
  type Module,
  type Plugin,
  type Provider,
  type Rule,
} from '@tolva/plugin';
import { golangciLint } from './golangci-lint.ts';
import { ruff, type LintFinding } from './ruff.ts';
import { ruffIgnores } from './ruff-ignores.ts';

export { byteOffset } from './row-column.ts';
export { failureOf, golangciLint, golangciLintTool, parseGolangciJson } from './golangci-lint.ts';
export { parseRuffJson, ruff, ruffTool } from './ruff.ts';

export const ruffFinding = lintRule(
  ruff,
  'lint/ruff',
  'Python findings of ruff where CI publishes none, fixed with its safe fixes',
  'Fix each ruff finding the way the ruff documentation for its rule describes, keeping what the code does. Do not add noqa comments or ignore the rule; when a finding is a false positive, leave it and say why in the pull request.',
);

export const golangciLintFinding = lintRule(
  golangciLint,
  'lint/golangci-lint',
  'Go findings of golangci-lint’s default linters where CI publishes none, fixed with their suggested fix',
  'Fix each golangci-lint finding the way its linter’s documentation describes, keeping what the code does: handle an unchecked error rather than discarding it. Do not add nolint comments; when a finding is a false positive, leave it and say why in the pull request.',
);

export const lint: Module = {
  id: 'lint',
  summary: 'Language linters run locally when CI publishes no SARIF for them: ruff, golangci-lint',
  appliesTo: (facts) => facts.languages.includes('python') || facts.languages.includes('go'),
  providers: [ruff, golangciLint],
  rules: [ruffFinding, golangciLintFinding],
  ignoreFiles: [ruffIgnores],
};

function lintRule(
  provider: Provider<AnchoredFinding<LintFinding>[]>,
  id: string,
  summary: string,
  brief: string,
) {
  const rule: Rule = {
    id,
    summary,
    aspect: 'maintainability',
    severity: 'low',
    uses: [provider.id],
    brief,
    detect: (input) => outputOf(input, provider).map((finding) => findingSignal(rule, finding)),
    fix: async (signal, { fs }) => byteEditsFix(signal, fs),
  };
  return rule;
}

function findingSignal(rule: Rule, finding: AnchoredFinding<LintFinding>) {
  const signal = signalOf(rule, 'lint', {
    target: { kind: 'file', id: finding.path },
    location: { path: finding.path, startLine: finding.line },
    message: `${finding.code}: ${finding.message}`,
    value: { code: finding.code, ...(finding.edits && { edits: finding.edits }) },
    key: [finding.path, finding.code, finding.anchor],
    fixable: finding.edits ? 'deterministic' : 'agent',
  });
  return { ...signal, severity: finding.severity };
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-lint', modules: [lint] };

export default plugin;
