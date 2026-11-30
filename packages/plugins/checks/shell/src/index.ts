import {
  outputOf,
  signalOf,
  type AnchoredFinding,
  type Module,
  type Plugin,
  type Rule,
} from '@tolva/plugin';
import { appliesByColumns, shellcheckFix, type LineFix } from './fix.ts';
import { shellcheck, type ShellFinding } from './shellcheck.ts';
import { shellcheckIgnores } from './shellcheck-ignores.ts';

export { applied, shellcheckFix, type LineFix } from './fix.ts';
export { parseShellcheckJson, shellcheck, shellcheckTool, type Replacement } from './shellcheck.ts';

export const shellcheckFinding: Rule = {
  id: 'shell/shellcheck',
  summary: 'Shell script findings of shellcheck, fixed with its own fix where it offers one',
  aspect: 'reliability',
  severity: 'medium',
  uses: [shellcheck.id],
  brief:
    'Fix each shell script finding the way the shellcheck wiki page for its code describes, keeping what the script does. Do not add shellcheck disable comments; when a finding is a false positive, leave it and say why in the pull request.',
  detect: (input) => outputOf(input, shellcheck).map(findingSignal),
  fix: async (signal, { fs }) => shellcheckFix(signal, fs),
};

export const shell: Module = {
  id: 'shell',
  summary: 'Shell scripts checked by shellcheck',
  appliesTo: (facts) => facts.languages.includes('shell'),
  providers: [shellcheck],
  rules: [shellcheckFinding],
  ignoreFiles: [shellcheckIgnores],
};

function findingSignal(finding: AnchoredFinding<ShellFinding>) {
  const fix = fixOf(finding);
  const signal = signalOf(shellcheckFinding, 'shell', {
    target: { kind: 'file', id: finding.path },
    location: { path: finding.path, startLine: finding.line },
    message: `${finding.code}: ${finding.message}`,
    value: { code: finding.code, ...(fix && { fix }) },
    key: [finding.path, finding.code, finding.anchor],
    fixable: fix ? 'deterministic' : 'agent',
  });
  return { ...signal, severity: finding.severity };
}

function fixOf({ text, replacements }: AnchoredFinding<ShellFinding>): LineFix | undefined {
  return replacements && appliesByColumns(text) ? { text, replacements } : undefined;
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-shell', modules: [shell] };

export default plugin;
