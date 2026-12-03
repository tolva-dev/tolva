import type { Ecosystem, Module, Plugin, Provider } from '@tolva/plugin';

/**
 * Language linters run locally when CI publishes no SARIF for them. The ecosystems join one rule
 * and provider each (module rules built with `lintRules`); it applies where one of them does.
 */
export const lint: Module = {
  id: 'lint',
  summary: 'Language linters the ecosystems add, run locally when CI publishes no SARIF for them',
  appliesTo: (facts, ecosystems = []) =>
    linters(ecosystems).some((provider) => provider.appliesTo?.(facts, ecosystems) ?? true),
  providers: [],
  rules: [],
};

/** The providers the ecosystems add to this module, in load order. */
export function linters(ecosystems: readonly Ecosystem[]): Provider[] {
  return ecosystems
    .flatMap((ecosystem) => ecosystem.moduleRules ?? [])
    .filter((addition) => addition.module === 'lint')
    .flatMap((addition) => addition.providers ?? []);
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-lint', modules: [lint] };

export default plugin;
