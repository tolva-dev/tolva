import {
  fingerprint,
  outputOf,
  relativeTo,
  reportArtifacts,
  type Module,
  type Plugin,
  type Provider,
  type Rule,
  type RuleInput,
  type Signal,
  type ToolFinding,
} from '@tolva/core';

export interface LocatedFinding extends ToolFinding {
  path: string | undefined;
}

export const sarifFindings: Provider<LocatedFinding[]> = {
  id: 'sarif-findings',
  async run({ reports, fs }) {
    const known = new Set(await fs.glob('**/*'));
    return (await reports.read(reportArtifacts.findings)).map((finding) => ({
      ...finding,
      path: finding.uri && (relativeTo(finding.uri, known) ?? finding.uri),
    }));
  },
};

const brief =
  'Fix each finding the way the tool’s rule describes. Do not suppress the rule or add ignore comments; when a finding is a false positive, leave it and say why in the pull request.';

export const sarifSecurity = sarifRule(
  'sarif/security',
  'Security findings from SARIF reports in tolva-findings',
  'security',
  true,
);
export const sarifOther = sarifRule(
  'sarif/findings',
  'Other findings from SARIF reports in tolva-findings, such as lint',
  'maintainability',
  false,
);

export const sarif: Module = {
  id: 'sarif',
  summary:
    'Findings of any SARIF-producing tool from the tolva-findings artifact (CodeQL, ESLint, RuboCop, clippy, ...)',
  appliesTo: () => true,
  requires: { artifacts: [reportArtifacts.findings] },
  providers: [sarifFindings],
  rules: [sarifSecurity, sarifOther],
};

function sarifRule(id: string, summary: string, aspect: Rule['aspect'], security: boolean): Rule {
  return {
    id,
    summary,
    aspect,
    severity: security ? 'high' : 'low',
    uses: [sarifFindings.id],
    brief,
    detect: (input: RuleInput) =>
      outputOf(input, sarifFindings)
        .filter((finding) => finding.security === security)
        .map((finding) => toSignal(id, finding)),
  };
}

function toSignal(rule: string, finding: LocatedFinding): Signal {
  const location = finding.path ? { path: finding.path, startLine: finding.line ?? 1 } : null;
  const anchor = finding.stableKey ?? String(finding.line ?? 0);
  return {
    rule,
    module: 'sarif',
    severity: finding.severity,
    target: { kind: 'finding', id: `${finding.tool}/${finding.ruleId}` },
    location,
    message: `${finding.tool} ${finding.ruleId}: ${finding.message}`,
    value: { tool: finding.tool, ruleId: finding.ruleId },
    fingerprint: fingerprint(rule, finding.tool, finding.ruleId, finding.path ?? '', anchor),
    fixable: 'agent',
  };
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-sarif', modules: [sarif] };

export default plugin;
