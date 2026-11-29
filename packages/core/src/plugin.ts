import { fingerprint } from './fingerprint.ts';
import type { Module, Rule } from './module.ts';
import type { Location, Signal } from './signal.ts';

/** A package of modules tolva loads from `plugins:` in its configuration; built-in modules are one too. */
export interface Plugin {
  name: string;
  modules: Module[];
}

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
