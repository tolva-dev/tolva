import type { Module, Plugin } from '@tolva/core';
import { dependencyCycle } from './cycles.ts';
import { moduleGraph } from './graph.ts';
import { avgInstability, cycleCount, exportedCount, maxFanOut } from './values.ts';

export { dependencyCycle } from './cycles.ts';
export { moduleGraph, moduleGraphTool, parseModuleGraph, productGraph } from './graph.ts';
export type { GraphCycle, GraphFile, ModuleGraph } from './graph.ts';
export { averageInstability } from './instability.ts';
export { typeOnlyEdges, type TypeOnlyEdges } from './options.ts';
export { avgInstability, cycleCount, exportedCount, maxFanOut } from './values.ts';

/** The languages tolva-metrics reads imports of, as facts name them. */
const covered = new Set(['javascript', 'typescript', 'python', 'go', 'rust', 'jvm', 'ruby']);

export const architecture: Module = {
  id: 'architecture',
  summary:
    'Module structure: import cycles, coupling, and exported API surface from the import graph tolva-metrics builds',
  appliesTo: (facts) => facts.languages.some((language) => covered.has(language)),
  providers: [moduleGraph],
  rules: [dependencyCycle, cycleCount, maxFanOut, avgInstability, exportedCount],
};

export const plugin: Plugin = {
  name: '@tolva/plugin-checks-architecture',
  modules: [architecture],
};

export default plugin;
