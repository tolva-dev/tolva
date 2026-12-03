import type { Module, Plugin } from '@tolva/plugin';
import { unusedExport, unusedFile } from './code.ts';
import { unusedDependency, unusedDevDependency } from './dependencies.ts';
import { fedProviders } from './fed.ts';

export { unusedExport, unusedFile } from './code.ts';
export { unusedDependency, unusedDevDependency } from './dependencies.ts';
export { lockfileSync } from './lockfile-sync.ts';

/**
 * Unused files, exports, and dependencies. The ecosystems feed its rules with one provider each
 * (module rules with `feeds`), which return `UnusedItem`s; it applies where one of them does.
 */
export const unused: Module = {
  id: 'unused',
  summary: 'Unused files, exports, and dependencies, found by the tools the ecosystems feed it',
  appliesTo: (facts, ecosystems = []) =>
    fedProviders(ecosystems).some((provider) => provider.appliesTo?.(facts, ecosystems) ?? true),
  providers: [],
  rules: [unusedFile, unusedExport, unusedDependency, unusedDevDependency],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-unused', modules: [unused] };

export default plugin;
