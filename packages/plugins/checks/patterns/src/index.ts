import {
  byteEditsFix,
  outputOf,
  signalOf,
  type AnchoredFinding,
  type Ecosystem,
  type Module,
  type Plugin,
  type Rule,
} from '@tolva/plugin';
import { semgrep, type PatternFinding } from './semgrep.ts';
import { semgrepIgnores } from './semgrep-ignores.ts';

export { ruleIdOf } from './rule-files.ts';
export { parseSemgrepJson, semgrep, semgrepTool } from './semgrep.ts';

const brief =
  'Fix each match of the repository’s Semgrep rule the way the rule’s message describes, keeping what the code does. Do not add nosemgrep comments or narrow the rule; when a match is a false positive, leave it and say why in the pull request.';

export const patternSecurity = patternRule(
  'patterns/security',
  'Matches of the repository’s own Semgrep rules in the security category',
  'security',
  true,
);
export const patternFindings = patternRule(
  'patterns/findings',
  'Matches of the repository’s own Semgrep rules, fixed with the rule’s fix where it has one',
  'maintainability',
  false,
);

export const patterns: Module = {
  id: 'patterns',
  summary: 'The repository’s own Semgrep rules (.semgrep.yml, .semgrep/), matched by Semgrep',
  appliesTo: (facts) => facts.languages.includes('semgrep'),
  providers: [semgrep],
  rules: [patternSecurity, patternFindings],
  ignoreFiles: [semgrepIgnores],
};

/** Semgrep rule files as a language fact, so the module applies only where there are rules. */
export const semgrepRules: Ecosystem = {
  id: 'semgrep',
  markers: [
    { glob: '.semgrep.{yml,yaml}', fact: 'languages', value: 'semgrep' },
    { glob: '.semgrep/**/*.{yml,yaml}', fact: 'languages', value: 'semgrep' },
  ],
};

function patternRule(id: string, summary: string, aspect: Rule['aspect'], security: boolean) {
  const rule: Rule = {
    id,
    summary,
    aspect,
    severity: security ? 'high' : 'medium',
    uses: [semgrep.id],
    brief,
    detect: (input) =>
      outputOf(input, semgrep)
        .filter((finding) => finding.security === security)
        .map((finding) => findingSignal(rule, finding)),
    fix: async (signal, { fs }) => byteEditsFix(signal, fs),
  };
  return rule;
}

function findingSignal(rule: Rule, finding: AnchoredFinding<PatternFinding>) {
  const signal = signalOf(rule, 'patterns', {
    target: { kind: 'file', id: finding.path },
    location: { path: finding.path, startLine: finding.line },
    message: `${finding.code}: ${finding.message}`,
    value: { code: finding.code, ...(finding.edits && { edits: finding.edits }) },
    key: [finding.path, finding.code, finding.anchor],
    fixable: finding.edits ? 'deterministic' : 'agent',
  });
  return { ...signal, severity: finding.severity };
}

export const plugin: Plugin = {
  name: '@tolva/plugin-checks-patterns',
  ecosystems: [semgrepRules],
  modules: [patterns],
};

export default plugin;
