import { createHash } from 'node:crypto';
import type { Location, Module, Plugin, Provider, Rule, RuleInput, Signal } from './contract.ts';

export interface SignalSpec {
  target: Signal['target'];
  location: Location | null;
  message: string;
  value?: Record<string, unknown>;
  /** What identifies this signal across commits besides the rule, such as a path and a name. */
  key: string[];
  fixable: Signal['fixable'];
}

export function definePlugin(plugin: Plugin): Plugin {
  return plugin;
}

export function fingerprint(...parts: string[]): string {
  return createHash('sha256').update(parts.join('\u0000')).digest('hex').slice(0, 16);
}

export function signalOf(rule: Rule, module: string, spec: SignalSpec): Signal {
  return {
    rule: rule.id,
    module,
    severity: rule.severity,
    target: spec.target,
    location: spec.location,
    message: spec.message,
    value: spec.value ?? {},
    fingerprint: fingerprint(rule.id, ...spec.key),
    fixable: spec.fixable,
  };
}

/** The output of a provider the rule lists in `uses`. */
export function outputOf<Output>(input: RuleInput, provider: Provider<Output>): Output {
  if (!input.outputs.has(provider.id)) throw new Error(`provider ${provider.id} has not run`);
  return input.outputs.get(provider.id) as Output;
}

/** Problems that keep a loaded value from being used as a plugin, empty when it is one. */
export function pluginIssues(value: unknown): string[] {
  const plugin = value as Partial<Plugin> | undefined;
  if (!plugin || typeof plugin.name !== 'string')
    return ['it does not export a plugin with a name'];
  if (!Array.isArray(plugin.modules)) return [`${plugin.name} has no modules array`];
  return plugin.modules.flatMap((module: Partial<Module>, index) =>
    typeof module.id === 'string' &&
    typeof module.appliesTo === 'function' &&
    Array.isArray(module.rules) &&
    Array.isArray(module.providers)
      ? []
      : [`${plugin.name} module ${module.id ?? index} needs id, appliesTo, providers, and rules`],
  );
}
