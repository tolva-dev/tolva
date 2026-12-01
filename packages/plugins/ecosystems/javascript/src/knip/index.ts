import type { ModuleRules } from '@tolva/plugin';
import { knip } from './knip.ts';
import { knipIgnores } from './knip-ignores.ts';

/**
 * knip feeds every rule of the `unused` module. It runs with every plugin off and a tolva config, so
 * no repository code runs; with `modules.unused.runRepositoryConfigs: true` it uses the repository's
 * configuration and plugins, which run its config files.
 */
export const unusedRules: ModuleRules = {
  module: 'unused',
  providers: [knip],
  rules: [],
  feeds: ['unused/file', 'unused/export', 'unused/dependency', 'unused/dev-dependency'],
  ignoreFiles: [knipIgnores],
};
