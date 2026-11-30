import type { Module, Plugin } from '@tolva/core';
import { manifestFiles } from './files.ts';
import { noLinter } from './linters.ts';

/** Manifests and conventions; the ecosystems add the rules for their own manifests. */
export const manifest: Module = {
  id: 'manifest',
  summary: 'Manifests and conventions: package license fields, linters, and test scripts',
  appliesTo: () => true,
  providers: [manifestFiles],
  rules: [noLinter],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-manifest', modules: [manifest] };

export default plugin;
