import { outputOf, signalOf, type Module, type Plugin, type Rule } from '@tolva/plugin';
import { actionlint } from './actionlint.ts';
import { actionlintIgnores, zizmorIgnores } from './ignores.ts';
import { zizmor, type ZizmorFinding } from './zizmor.ts';

export { actionlint, actionlintTool, parseActionlintJson } from './actionlint.ts';
export { parseZizmorJson, zizmor, zizmorTool, type ZizmorFinding } from './zizmor.ts';

const brief =
  'Fix each workflow finding the way the tool describes, keeping what the workflow does. Do not add ignore comments or tool configuration; when a finding is a false positive, leave it and say why in the pull request.';

/** zizmor audits the built-in `actions/*` rules already report: unpinned actions, expression injection. */
const coveredAudits = new Set(['unpinned-uses', 'template-injection']);
/** actionlint's untrusted-input check, which `actions/expression-injection` already reports. */
const untrustedInput = /is potentially untrusted/;

export const actionlintError: Rule = {
  id: 'workflows/actionlint',
  summary: 'Workflow errors actionlint finds: syntax, types of expressions, runner labels',
  aspect: 'reliability',
  severity: 'medium',
  uses: [actionlint.id],
  brief,
  detect: (input) =>
    outputOf(input, actionlint)
      .filter((finding) => !untrustedInput.test(finding.message))
      .map((finding) =>
        signalOf(actionlintError, 'workflows', {
          target: { kind: 'file', id: finding.path },
          location: { path: finding.path, startLine: finding.line },
          message: `${finding.code}: ${finding.message}`,
          value: { kind: finding.code },
          key: [finding.path, finding.code, finding.anchor],
          fixable: 'agent',
        }),
      ),
};

export const zizmorFinding: Rule = {
  id: 'workflows/zizmor',
  summary: 'Workflow security findings of zizmor, at the severity zizmor gives them',
  aspect: 'security',
  severity: 'medium',
  uses: [zizmor.id],
  brief,
  detect: (input) =>
    outputOf(input, zizmor)
      .filter((finding) => !coveredAudits.has(finding.code))
      .map(zizmorSignal),
};

export const workflows: Module = {
  id: 'workflows',
  summary: 'GitHub Actions workflows checked by actionlint and zizmor',
  appliesTo: (facts) => facts.ci.includes('github-actions'),
  providers: [actionlint, zizmor],
  rules: [actionlintError, zizmorFinding],
  ignoreFiles: [actionlintIgnores, zizmorIgnores],
};

function zizmorSignal(finding: ZizmorFinding) {
  const signal = signalOf(zizmorFinding, 'workflows', {
    target: { kind: 'file', id: finding.path },
    location: { path: finding.path, startLine: finding.line },
    message: `${finding.code}: ${finding.message}`,
    value: { audit: finding.code, confidence: finding.confidence },
    key: [finding.path, finding.code, finding.route],
    fixable: 'agent',
  });
  return { ...signal, severity: finding.severity };
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-workflows', modules: [workflows] };

export default plugin;
