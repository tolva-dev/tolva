import type { Module, Plugin } from '@tolva/core';
import { codeMetrics, sourceFiles } from '@tolva/plugin';
import { longFiles } from './long-files.ts';
import { codeLines, fileCount } from './values.ts';

export { longFiles } from './long-files.ts';
export { codeLines, fileCount } from './values.ts';

export const metrics: Module = {
  id: 'metrics',
  summary: 'Code metrics: file length, and code size measured by tolva-metrics',
  appliesTo: () => true,
  providers: [sourceFiles, codeMetrics],
  rules: [longFiles, codeLines, fileCount],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-metrics', modules: [metrics] };

export default plugin;
