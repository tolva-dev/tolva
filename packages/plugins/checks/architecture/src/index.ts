import type { Module, Plugin } from '@tolva/core';
import { classCount, maxDit, maxLcom4, maxWmc } from './classes.ts';
import { lowCohesion } from './cohesion.ts';
import { dependencyCycle } from './cycles.ts';
import { moduleGraph } from './graph.ts';
import { avgInstability, cycleCount, exportedCount, maxFanOut } from './values.ts';

export { classCount, maxDit, maxLcom4, maxWmc } from './classes.ts';
export { lowCohesion } from './cohesion.ts';
export { dependencyCycle } from './cycles.ts';
export { moduleGraph, moduleGraphTool, parseModuleGraph, productGraph } from './graph.ts';
export type { GraphClass, GraphCycle, GraphFile, ModuleGraph } from './graph.ts';
export { averageInstability } from './instability.ts';
export { maxLcom4Of, typeOnlyEdges, type TypeOnlyEdges } from './options.ts';
export { avgInstability, cycleCount, exportedCount, maxFanOut } from './values.ts';

/** The languages tolva-metrics reads imports of, as facts name them. */
const covered = new Set(['javascript', 'typescript', 'python', 'go', 'rust', 'jvm', 'ruby']);

export const architecture: Module = {
  id: 'architecture',
  summary:
    'Module structure: import cycles, coupling, exported API surface, and class metrics from the import graph tolva-metrics builds',
  appliesTo: (facts) => facts.languages.some((language) => covered.has(language)),
  providers: [moduleGraph],
  rules: [
    dependencyCycle,
    lowCohesion,
    cycleCount,
    maxFanOut,
    avgInstability,
    exportedCount,
    classCount,
    maxWmc,
    maxLcom4,
    maxDit,
  ],
};

export const plugin: Plugin = {
  name: '@tolva/plugin-checks-architecture',
  modules: [architecture],
};

export default plugin;
