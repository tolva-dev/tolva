import type { Module, Plugin } from '@tolva/plugin';
import { unusedExport, unusedFile } from './code.ts';
import { unusedDependency, unusedDevDependency } from './dependencies.ts';
import { knip, knipTool } from './knip.ts';

export { unusedExport, unusedFile } from './code.ts';
export { lockfileSync, unusedDependency, unusedDevDependency } from './dependencies.ts';
export { knip, knipTool, parseKnipJson, type UnusedItem, type UnusedKind } from './knip.ts';
export { withoutDependency } from './manifest.ts';

/**
 * Unused code and dependencies of JavaScript and TypeScript, found by knip. knip runs the
 * repository's JavaScript config files, so the module runs only when the repository opts in with
 * `modules.unused.runRepositoryConfigs: true`.
 */
export const unused: Module = {
  id: 'unused',
  summary: 'Unused files, exports, and dependencies of JavaScript and TypeScript, found by knip',
  appliesTo: (facts) => ['javascript', 'typescript'].some((l) => facts.languages.includes(l)),
  requires: { tools: [knipTool], optIn: 'runRepositoryConfigs' },
  providers: [knip],
  rules: [unusedFile, unusedExport, unusedDependency, unusedDevDependency],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-unused', modules: [unused] };

export default plugin;
