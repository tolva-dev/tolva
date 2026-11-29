import type { Module, Plugin } from '@tolva/core';
import { noLinter, noTestScript } from './conformance.ts';
import { manifestFiles } from './files.ts';
import { missingManifestLicense } from './license.ts';

export const manifest: Module = {
  id: 'manifest',
  summary: 'Manifests and conventions: package license fields, linters, and test scripts',
  appliesTo: () => true,
  providers: [manifestFiles],
  rules: [missingManifestLicense, noLinter, noTestScript],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-manifest', modules: [manifest] };

export default plugin;
