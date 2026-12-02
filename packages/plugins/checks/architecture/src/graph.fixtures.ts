import type { GraphCycle, GraphFile } from './graph.ts';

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

export function cycle(id: string, members: string[]): GraphCycle {
  return { id, size: members.length, members };
}

/** The engine's graph report around `files` and `cycles`, the same at run time unless given. */
export function graphReport(
  files: GraphFile[],
  cycles: GraphCycle[] = [],
  runtimeCycles = cycles,
): string {
  return JSON.stringify({
    schema: 1,
    files,
    directories: [],
    cycles,
    runtimeCycles,
    external: [],
    totals: {},
  });
}
