import type { GraphClass, GraphCycle, GraphFile } from './graph.ts';

/** A graph file importing `imports`, with the counts the engine would report left at zero. */
export function graphFile(
  path: string,
  imports: string[] = [],
  exportedCount = 0,
  typeOnly: string[] = [],
): GraphFile {
  return {
    path,
    language: 'typescript',
    fanIn: 0,
    fanOut: imports.length,
    instability: 0,
    imports,
    typeOnly,
    external: [],
    unresolved: 0,
    exportedCount,
    exported: [],
  };
}

/** A class of `path` with the CK metrics given, the others left at zero. */
export function graphClass(
  path: string,
  name: string,
  metrics: Partial<GraphClass> = {},
): GraphClass {
  return {
    path,
    name,
    line: 1,
    superclass: null,
    methods: 0,
    wmc: 0,
    dit: 0,
    noc: 0,
    lcom4: 0,
    ...metrics,
  };
}

export function cycle(id: string, members: string[]): GraphCycle {
  return { id, size: members.length, members };
}

/** The engine's graph report around `files`, `cycles` (the same at run time unless given), and `classes`. */
export function graphReport(
  files: GraphFile[],
  cycles: GraphCycle[] = [],
  runtimeCycles = cycles,
  classes: GraphClass[] = [],
): string {
  return JSON.stringify({
    schema: 1,
    files,
    directories: [],
    cycles,
    runtimeCycles,
    external: [],
    classes,
    totals: {},
  });
}
