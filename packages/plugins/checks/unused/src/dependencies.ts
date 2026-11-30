import { outputIfRan, signalOf, type Rule, type RuleInput, type Signal } from '@tolva/plugin';
import type { FixContext, FixStep } from '@tolva/plugin';
import { cargoMachete } from './cargo-machete.ts';
import { withoutCrate } from './cargo-manifest.ts';
import { knip, type UnusedItem, type UnusedKind } from './knip.ts';
import { lockfileSync } from './lockfile-sync.ts';
import { withoutDependency } from './manifest.ts';

export const unusedDependency: Rule = dependencyRule('dependency', 'dependencies', 'medium');
export const unusedDevDependency: Rule = dependencyRule('devDependency', 'devDependencies', 'low');

/** How one kind of manifest is edited, and which ecosystem syncs its lockfile. */
interface ManifestKind {
  ecosystem: string;
  without(text: string, field: string, name: string): string | undefined;
}

const cargoToml: ManifestKind = {
  ecosystem: 'rust',
  without: (text, _, name) => withoutCrate(text, name),
};
const packageJson: ManifestKind = { ecosystem: 'javascript', without: withoutDependency };

function dependencyRule(kind: UnusedKind, field: string, severity: Rule['severity']): Rule {
  const rule: Rule = {
    id: kind === 'dependency' ? 'unused/dependency' : 'unused/dev-dependency',
    summary: `Packages in ${field} of a package.json or Cargo.toml that nothing uses`,
    aspect: 'maintainability',
    severity,
    uses: kind === 'dependency' ? [knip.id, cargoMachete.id] : [knip.id],
    detect: (input) => dependencySignals(rule, kind, field, input),
    fix: (signal, context) => removeDependency(signal, context),
  };
  return rule;
}

function dependencySignals(rule: Rule, kind: UnusedKind, field: string, input: RuleInput) {
  const items = [knip, cargoMachete].flatMap((provider) => outputIfRan(input, provider) ?? []);
  return items
    .filter((item) => item.kind === kind)
    .map((item) =>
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
  const sync = lockfileSync(input.ecosystems, input.facts, manifestKind(item.path).ecosystem);
  return sync ? 'deterministic' : 'none';
}

/** The manifest without the package, then the lockfile synced by the repository's package manager. */
async function removeDependency(signal: Signal, context: FixContext): Promise<FixStep[]> {
  const { name, field, manifest } = signal.value;
  if (typeof name !== 'string' || typeof field !== 'string' || typeof manifest !== 'string')
    return [];
  const kind = manifestKind(manifest);
  const sync = lockfileSync(context.ecosystems ?? [], context.facts, kind.ecosystem);
  const text = await context.fs.read(manifest);
  const content = text === undefined ? undefined : kind.without(text, field, name);
  if (!sync || content === undefined) return [];
  return [{ path: manifest, content }, ...sync];
}

function manifestKind(path: string): ManifestKind {
  return /(^|\/)Cargo\.toml$/.test(path) ? cargoToml : packageJson;
}
