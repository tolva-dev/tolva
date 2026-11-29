import { definePlugin, type Module } from '@tolva/core';
import { actions } from './actions/index.ts';
import { ci } from './ci/index.ts';
import { community } from './community/index.ts';
import { container } from './container/index.ts';
import { coverage } from './coverage/index.ts';
import { docs } from './docs/index.ts';
import { features } from './features/index.ts';
import { licenses } from './licenses/index.ts';
import { lockfile } from './lockfile/index.ts';
import { manifest } from './manifest/index.ts';
import { metrics } from './metrics/index.ts';
import { repository } from './repository/index.ts';
import { runtime } from './runtime/index.ts';
import { sarif } from './sarif/index.ts';
import { secrets } from './secrets/index.ts';
import { tests } from './tests/index.ts';
import { types } from './types/index.ts';

export {
  actions,
  ci,
  community,
  container,
  coverage,
  docs,
  features,
  licenses,
  lockfile,
  manifest,
  metrics,
  repository,
  runtime,
  sarif,
  secrets,
  tests,
  types,
};
export { coverageArtifact } from './coverage/index.ts';
export { localModule, type LocalRule } from './local/index.ts';
export { runtimeModule, type RuntimeSpec } from './runtime/index.ts';
export { failedTestIds } from './tests/flaky.ts';
export { isTestFile } from './shared/source-files.ts';
export { testsArtifact, testsIn } from './tests/index.ts';
export { patchCoverage, type PatchCoverage } from './coverage/patch.ts';

const modules: Module[] = [
  repository,
  features,
  actions,
  ci,
  coverage,
  types,
  metrics,
  docs,
  runtime,
  container,
  manifest,
  lockfile,
  tests,
  sarif,
  secrets,
  community,
  licenses,
];

/** tolva's own modules, loaded like any plugin. */
export const builtinPlugin = definePlugin({ name: '@tolva/modules', modules });
export const builtinModules = builtinPlugin.modules;
