import type { Module, Plugin } from '@tolva/core';
import { codeMetrics, sourceFiles } from '@tolva/plugin';
import { functionLengthP90, halsteadVolumeTotal, maintainabilityAvg } from './function-values.ts';
import { longFiles } from './long-files.ts';
import { codeLines, fileCount } from './values.ts';

export { functionLengthP90, halsteadVolumeTotal, maintainabilityAvg } from './function-values.ts';
export { longFiles } from './long-files.ts';
export { codeLines, fileCount } from './values.ts';

export const metrics: Module = {
  id: 'metrics',
  summary:
    'Code metrics: file length, and code size, function length, Halstead volume, and maintainability measured by tolva-metrics',
  appliesTo: () => true,
  providers: [sourceFiles, codeMetrics],
  rules: [
    longFiles,
    codeLines,
    fileCount,
    functionLengthP90,
    halsteadVolumeTotal,
    maintainabilityAvg,
  ],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-metrics', modules: [metrics] };

export default plugin;
