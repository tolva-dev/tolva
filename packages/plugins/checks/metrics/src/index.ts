import type { Module, Plugin } from '@tolva/core';
import { codeHistory, codeMetrics, sourceFiles } from '@tolva/plugin';
import { functionLengthP90, halsteadVolumeTotal, maintainabilityAvg } from './function-values.ts';
import { churnFiles, hotspotTopScore } from './history-values.ts';
import { longFiles } from './long-files.ts';
import { assertionDensity, testRatio } from './test-values.ts';
import { codeLines, fileCount } from './values.ts';

export { functionLengthP90, halsteadVolumeTotal, maintainabilityAvg } from './function-values.ts';
export { churnFiles, hotspotTopScore } from './history-values.ts';
export { longFiles } from './long-files.ts';
export { assertionDensity, testRatio } from './test-values.ts';
export { codeLines, fileCount } from './values.ts';

export const metrics: Module = {
  id: 'metrics',
  summary:
    'Code metrics: file length, and code size, function length, Halstead volume, maintainability, churn, hotspots, test ratio, and assertion density measured by tolva-metrics',
  appliesTo: () => true,
  providers: [sourceFiles, codeMetrics, codeHistory],
  rules: [
    longFiles,
    codeLines,
    fileCount,
    functionLengthP90,
    halsteadVolumeTotal,
    maintainabilityAvg,
    churnFiles,
    hotspotTopScore,
    testRatio,
    assertionDensity,
  ],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-metrics', modules: [metrics] };

export default plugin;
