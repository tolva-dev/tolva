import { byteEditsFix, type ByteEdit } from './byte-edits.ts';
import type { Provider, Rule } from './contract.ts';
import type { ModuleRules } from './ecosystem-checks.ts';
import { outputOf, signalOf } from './helpers.ts';
import type { IgnoreFile } from './ignore-files.ts';
import type { AnchoredFinding, LineFinding } from './tool-files.ts';

/** One finding of a linter fed to the `lint` module. */
export interface LintFinding extends LineFinding {
  /** The tool's own fix, when it marks it safe to apply. */
  edits?: ByteEdit[];
}

/** A linter one language feeds to the `lint` module: its provider and the rule that reports it. */
export interface LintSpec {
  /** The rule's id, `lint/<tool>`. */
  id: string;
  summary: string;
  brief: string;
  provider: Provider<AnchoredFinding<LintFinding>[]>;
  ignoreFiles?: IgnoreFile[];
}

/**
 * The module rules that join a linter to the `lint` module: one rule reporting each finding of the
 * provider, fixed with the tool's own byte edits where it has them.
 */
export function lintRules(spec: LintSpec): ModuleRules {
  return {
    module: 'lint',
    providers: [spec.provider],
    rules: [lintRule(spec)],
    ...(spec.ignoreFiles && { ignoreFiles: spec.ignoreFiles }),
  };
}

function lintRule({ id, summary, brief, provider }: LintSpec): Rule {
  const rule: Rule = {
    id,
    summary,
    aspect: 'maintainability',
    severity: 'low',
    uses: [provider.id],
    brief,
    detect: (input) =>
      outputOf(input, provider).map((finding) => editableFindingSignal(rule, 'lint', finding)),
    fix: async (signal, { fs }) => byteEditsFix(signal, fs),
  };
  return rule;
}

/**
 * The signal of one finding of `module`'s rule: fixed deterministically with the tool's byte edits
 * where it has them, else by an agent, at the finding's own severity.
 */
export function editableFindingSignal(
  rule: Rule,
  module: string,
  finding: AnchoredFinding<LintFinding>,
) {
  const signal = signalOf(rule, module, {
    target: { kind: 'file', id: finding.path },
    location: { path: finding.path, startLine: finding.line },
    message: `${finding.code}: ${finding.message}`,
    value: { code: finding.code, ...(finding.edits && { edits: finding.edits }) },
    key: [finding.path, finding.code, finding.anchor],
    fixable: finding.edits ? 'deterministic' : 'agent',
  });
  return { ...signal, severity: finding.severity };
}
