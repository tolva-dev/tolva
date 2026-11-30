import { outputOf, signalOf, type Rule, type RuleInput, type Signal } from '@tolva/plugin';
import type { Ecosystem, FixCommand, FixContext, FixStep, RepoFacts } from '@tolva/plugin';
import { knip, type UnusedKind } from './knip.ts';
import { withoutDependency } from './manifest.ts';

export const unusedDependency: Rule = dependencyRule('dependency', 'dependencies', 'medium');
export const unusedDevDependency: Rule = dependencyRule('devDependency', 'devDependencies', 'low');

function dependencyRule(kind: UnusedKind, field: string, severity: Rule['severity']): Rule {
  const rule: Rule = {
    id: kind === 'dependency' ? 'unused/dependency' : 'unused/dev-dependency',
    summary: `Packages in ${field} of a package.json that nothing imports or runs`,
    aspect: 'maintainability',
    severity,
    uses: [knip.id],
    detect: (input) => dependencySignals(rule, kind, field, input),
    fix: (signal, context) => removeDependency(signal, context),
  };
  return rule;
}

function dependencySignals(rule: Rule, kind: UnusedKind, field: string, input: RuleInput) {
  const fixable = lockfileSync(input.ecosystems, input.facts) ? 'deterministic' : 'none';
  return outputOf(input, knip)
    .filter((item) => item.kind === kind)
    .map((item) =>
      signalOf(rule, 'unused', {
        target: { kind: 'package', id: item.name },
        location: { path: item.path, startLine: item.line },
        message: `${item.name} in ${field} of ${item.path} is unused`,
        value: { name: item.name, field, manifest: item.path },
        key: [item.path, item.name],
        fixable,
      }),
    );
}

/** The manifest without the package, then the lockfile synced by the repository's package manager. */
async function removeDependency(signal: Signal, context: FixContext): Promise<FixStep[]> {
  const { name, field, manifest } = signal.value;
  const sync = lockfileSync(context.ecosystems ?? [], context.facts);
  if (typeof name !== 'string' || typeof field !== 'string' || typeof manifest !== 'string')
    return [];
  const text = await context.fs.read(manifest);
  const content = text === undefined ? undefined : withoutDependency(text, field, name);
  if (!sync || content === undefined) return [];
  return [{ path: manifest, content }, ...sync];
}

/**
 * Commands that sync every JavaScript lockfile the repository has after a manifest edit: none
 * without a lockfile, undefined when a package manager in use has no such command (yarn).
 */
export function lockfileSync(
  ecosystems: readonly Ecosystem[],
  facts: RepoFacts,
): FixCommand[] | undefined {
  const javascript = ecosystems.find((ecosystem) => ecosystem.id === 'javascript');
  const managers = (javascript?.lockfiles ?? [])
    .map((spec) => spec.packageManager)
    .filter((manager) => facts.packageManagers.includes(manager));
  const syncs = managers.map((manager) =>
    javascript?.commands?.find((each) => each.packageManager === manager)?.syncLockfile?.(),
  );
  return syncs.every((sync) => sync !== undefined) ? syncs.flat() : undefined;
}
