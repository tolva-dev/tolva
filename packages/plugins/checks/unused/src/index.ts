import type { Module, Plugin } from '@tolva/plugin';
import { cargoMachete } from './cargo-machete.ts';
import { unusedExport, unusedFile } from './code.ts';
import { unusedDependency, unusedDevDependency } from './dependencies.ts';
import { knip } from './knip.ts';
import { knipIgnores } from './knip-ignores.ts';

export { cargoMachete, cargoMacheteTool, parseMacheteJson } from './cargo-machete.ts';
export { crateLine, withoutCrate } from './cargo-manifest.ts';
export { unusedExport, unusedFile } from './code.ts';
export { unusedDependency, unusedDevDependency } from './dependencies.ts';
export { lockfileSync } from './lockfile-sync.ts';
export { knip, knipTool, parseKnipJson, type UnusedItem, type UnusedKind } from './knip.ts';
export { withoutDependency } from './manifest.ts';

/**
 * Unused code and dependencies, one provider per ecosystem. knip (JavaScript and TypeScript) runs
 * the repository's JavaScript config files, so it runs only when the repository opts in with
 * `modules.unused.runRepositoryConfigs: true`; cargo-machete (Rust) only reads sources and needs
 * no opt-in.
 */
export const unused: Module = {
  id: 'unused',
  summary: 'Unused files, exports, and dependencies, found by knip and cargo-machete',
  appliesTo: (facts) =>
    ['javascript', 'typescript', 'rust'].some((language) => facts.languages.includes(language)),
  providers: [knip, cargoMachete],
  rules: [unusedFile, unusedExport, unusedDependency, unusedDevDependency],
  ignoreFiles: [knipIgnores],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-unused', modules: [unused] };

export default plugin;
