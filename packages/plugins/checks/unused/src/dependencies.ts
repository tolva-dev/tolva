import { signalOf, type Rule, type RuleInput, type Signal, type UnusedKind } from '@tolva/plugin';
import type { Ecosystem, FixContext, FixStep, UnusedItem } from '@tolva/plugin';
import { fedItems } from './fed.ts';
import { lockfileSync } from './lockfile-sync.ts';

export const unusedDependency: Rule = dependencyRule('dependency', 'dependencies', 'medium');
export const unusedDevDependency: Rule = dependencyRule('devDependency', 'devDependencies', 'low');

function dependencyRule(kind: UnusedKind, field: string, severity: Rule['severity']): Rule {
  const rule: Rule = {
    id: kind === 'dependency' ? 'unused/dependency' : 'unused/dev-dependency',
    summary: `Packages in ${field} of a manifest that nothing uses`,
    aspect: 'maintainability',
    severity,
    uses: [],
    detect: (input) => dependencySignals(rule, kind, field, input),
    fix: (signal, context) => removeDependency(signal, context),
  };
  return rule;
}

function dependencySignals(rule: Rule, kind: UnusedKind, field: string, input: RuleInput) {
  return fedItems(input, rule.id, [kind]).map((item) =>
    signalOf(rule, 'unused', {
      target: { kind: 'package', id: item.name },
      location: { path: item.path, startLine: item.line },
      message: `${item.name} in ${field} of ${item.path} is unused`,
      value: { name: item.name, field, manifest: item.path },
      key: [item.path, item.name],
      fixable: fixable(item, input),
    }),
  );
}

function fixable(item: UnusedItem, input: RuleInput): Signal['fixable'] {
  const owner = manifestOwner(input.ecosystems, item.path);
  const sync = owner && lockfileSync(input.ecosystems, input.facts, owner.ecosystem.id);
  return sync ? 'deterministic' : 'none';
}

/** The manifest without the package, then the lockfile synced by the repository's package manager. */
async function removeDependency(signal: Signal, context: FixContext): Promise<FixStep[]> {
  const { name, field, manifest } = signal.value;
  if (typeof name !== 'string' || typeof field !== 'string' || typeof manifest !== 'string')
    return [];
  const ecosystems = context.ecosystems ?? [];
  const owner = manifestOwner(ecosystems, manifest);
  const sync = owner && lockfileSync(ecosystems, context.facts, owner.ecosystem.id);
  const text = await context.fs.read(manifest);
  const content = text === undefined ? undefined : owner?.edit.without(text, field, name);
  if (!sync || content === undefined) return [];
  return [{ path: manifest, content }, ...sync];
}

/** The ecosystem whose manifests have this file name, with how it edits them. */
function manifestOwner(ecosystems: readonly Ecosystem[], path: string) {
  const file = path.split('/').at(-1);
  return ecosystems
    .flatMap((ecosystem) => (ecosystem.manifestEdits ?? []).map((edit) => ({ ecosystem, edit })))
    .find(({ edit }) => edit.file === file);
}
