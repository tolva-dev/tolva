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
export { safeKnipConfig } from './knip-config.ts';
export {
  knip,
  knipSafeTool,
  knipTool,
  parseKnipJson,
  type UnusedItem,
  type UnusedKind,
} from './knip.ts';
export { withoutDependency } from './manifest.ts';

/**
 * Unused code and dependencies, one provider per ecosystem. knip (JavaScript and TypeScript) runs
 * with every plugin off and a tolva config, so no repository code runs; with
 * `modules.unused.runRepositoryConfigs: true` it uses the repository's configuration and plugins,
 * which run its config files. cargo-machete (Rust) only reads sources.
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
